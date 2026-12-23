/**
 * Billing context — routeهای پلن و اشتراک (Fastify).
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} (که error handler سراسری انجام می‌دهد).
 *
 * توجه: از گزینه schema در routeها استفاده نمی‌کنیم چون zod object به‌عنوان
 * JSON Schema معتبر نیست و باعث خطای "data/required must be array" در Fastify
 * می‌شود. اعتبارسنجی کامل داخل handler با zod.parse انجام می‌شود.
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createPlanUseCase, type CreatePlanInput } from '../application/create-plan.js';
import { getPlan } from '../application/get-plan.js';
import { listPlans } from '../application/list-plans.js';
import { createSubscriptionUseCase, type CreateSubscriptionInput } from '../application/create-subscription.js';
import { getSubscriptionByOrganization } from '../application/get-subscription.js';
import { handleSubscriptionEvent } from '../application/handle-subscription-event.js';
import { cancelSubscription } from '../application/cancel-subscription.js';
import { reactivateSubscription, type ReactivateSubscriptionInput } from '../application/reactivate-subscription.js';
import { issueInvoiceUseCase } from '../application/issue-invoice.js';
import { listInvoices } from '../application/list-invoices.js';
import { getInvoice } from '../application/get-invoice.js';
import { initiatePaymentUseCase } from '../application/initiate-payment.js';
import { handlePaymentCallbackUseCase } from '../application/handle-payment-callback.js';
import { voidInvoiceUseCase } from '../application/void-invoice.js';
import {
  evaluateDueSubscriptions,
  evaluateSubscriptionForOrganization,
} from '../application/evaluate-subscriptions.js';
import { changePlan } from '../application/change-plan.js';
import { runSubscriptionRenewals } from '../application/run-renewals.js';
import { retryFailedPaymentsUseCase } from '../application/retry-failed-payments.js';
import { schedulePlanPriceChange } from '../application/plan-price-schedule.js';
import { getRevenueReport } from '../application/revenue-report.js';
import type {
  Clock,
  IdGenerator,
  PlanRepository,
  SubscriptionRepository,
  InvoiceRepository,
  PaymentRepository,
  PaymentGateway,
} from '../application/ports.js';
import type {
  NotificationProvider,
  NotificationRepository,
  TemplateRegistry,
} from '../../notifications/application/ports.js';
import type { OutboxRepository } from '../../outbox/application/ports.js';

/** وابستگی‌های routeهای billing. */
export interface BillingRoutesDeps {
  planRepository: PlanRepository;
  subscriptionRepository: SubscriptionRepository;
  invoiceRepository: InvoiceRepository;
  paymentRepository: PaymentRepository;
  paymentGateway: PaymentGateway;
  clock: Clock;
  idGenerator: IdGenerator;
  /** کلید ادمین پلتفرم برای routeهای ops مثل اجرای ارزیابی چرخه حیات. */
  platformKey?: string;
  /** اختیاری: تحویل یادآوری‌های تمدید به اعلان‌های سازمانی. */
  notifications?: {
    notificationRepository: NotificationRepository;
    provider: NotificationProvider;
    templates?: TemplateRegistry;
  };
  /** اختیاری: انتشار یادآوری‌ها در outbox برای تحویل بیرونی با retry. */
  outbox?: { outboxRepository: OutboxRepository };
}

/** بررسی کلید ادمین پلتفرم (هدر x-platform-key). */
function isPlatformKeyValid(expected: string | undefined, provided: unknown): boolean {
  return (
    expected !== undefined &&
    expected !== '' &&
    typeof provided === 'string' &&
    provided === expected
  );
}

/** schema ایجاد پلن. */
const createPlanSchema = z.object({
  code: z.string().min(2).max(64),
  name: z.string().min(2).max(200),
  priceRial: z.coerce.number().int().nonnegative(),
  billingCycle: z.enum(['monthly', 'yearly']),
  trialDays: z.coerce.number().int().nonnegative().optional(),
  features: z.array(z.string()).optional(),
  limits: z
    .object({
      maxUsers: z.coerce.number().int().nonnegative().optional(),
      maxLocations: z.coerce.number().int().nonnegative().optional(),
      maxSkus: z.coerce.number().int().nonnegative().optional(),
      maxMonthlyOrders: z.coerce.number().int().nonnegative().optional(),
    })
    .optional(),
});

/** schema ساخت اشتراک. */
const createSubscriptionSchema = z.object({
  planId: z.string().uuid(),
  startAsTrial: z.coerce.boolean().optional(),
});

/** schema اعمال رویداد. */
const subscriptionEventSchema = z.object({
  event: z.enum([
    'PAYMENT_SUCCEEDED',
    'PAYMENT_FAILED',
    'TRIAL_ENDED',
    'GRACE_ENDED',
    'CANCEL_REQUESTED',
    'REACTIVATE_REQUESTED',
    'PERIOD_RENEWED',
  ]),
  billingCycle: z.enum(['monthly', 'yearly']).optional(),
});

/** schema پارامترهای مسیر سازمان. */
const organizationParamsSchema = z.object({
  organizationId: z.string(),
});

/** schema پارامترهای مسیر پلن/فاکتور. */
const idParamsSchema = z.object({
  id: z.string(),
});

/** schema بدنه صدور فاکتور. */
const issueInvoiceSchema = z.object({
  organizationId: z.string(),
  subscriptionId: z.string(),
  amountRial: z.coerce.number().int().nonnegative(),
  dueAt: z.coerce.string().datetime().optional(),
});

/** schema بدنه callback پرداخت. */
const paymentCallbackSchema = z.object({
  gatewayRef: z.string(),
});

/** schema بدنه reactivate. */
const reactivateSchema = z.object({
  billingCycle: z.enum(['monthly', 'yearly']).optional(),
});

/** ثبت routeهای billing. */
export function registerBillingRoutes(
  app: FastifyInstance,
  deps: BillingRoutesDeps,
): void {
  // --- پلن‌ها ---

  app.post('/plans', async (request, reply) => {
    const body = createPlanSchema.parse(request.body);
    const planInput: CreatePlanInput = {
      code: body.code,
      name: body.name,
      priceRial: body.priceRial,
      billingCycle: body.billingCycle,
    };
    if (body.trialDays !== undefined) planInput.trialDays = body.trialDays;
    if (body.features !== undefined) planInput.features = body.features;
    if (body.limits !== undefined) {
      planInput.limits = {
        ...(body.limits.maxUsers !== undefined && { maxUsers: body.limits.maxUsers }),
        ...(body.limits.maxLocations !== undefined && { maxLocations: body.limits.maxLocations }),
        ...(body.limits.maxSkus !== undefined && { maxSkus: body.limits.maxSkus }),
        ...(body.limits.maxMonthlyOrders !== undefined && { maxMonthlyOrders: body.limits.maxMonthlyOrders }),
      };
    }
    const plan = await createPlanUseCase(
      {
        planRepository: deps.planRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      planInput,
    );
    return reply.status(201).send(plan);
  });

  app.get('/plans', async () => {
    return listPlans({ planRepository: deps.planRepository });
  });

  app.get('/plans/:id', async (request) => {
    const params = idParamsSchema.parse(request.params);
    return getPlan({ planRepository: deps.planRepository }, params.id);
  });

  // --- اشتراک سازمان ---

  app.post('/organizations/:organizationId/subscription', async (request) => {
    const params = organizationParamsSchema.parse(request.params);
    const body = createSubscriptionSchema.parse(request.body);
    const subInput: CreateSubscriptionInput = {
      organizationId: params.organizationId,
      planId: body.planId,
    };
    if (body.startAsTrial !== undefined) subInput.startAsTrial = body.startAsTrial;
    return createSubscriptionUseCase(
      {
        planRepository: deps.planRepository,
        subscriptionRepository: deps.subscriptionRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      subInput,
    );
  });

  app.get('/organizations/:organizationId/subscription', async (request) => {
    const params = organizationParamsSchema.parse(request.params);
    // ارزیابی تنبل: اگر trial/دوره/مهلت گذشته باشد، وضعیت همان لحظه اصلاح می‌شود.
    await evaluateSubscriptionForOrganization(
      { subscriptionRepository: deps.subscriptionRepository, clock: deps.clock },
      params.organizationId,
    );
    return getSubscriptionByOrganization(
      { subscriptionRepository: deps.subscriptionRepository },
      params.organizationId,
    );
  });

  // اجرای سررسید اشتراک‌ها (trial/period/grace) — عملیات ادمین پلتفرم.
  // برای cron/Scheduler هم قابل فراخوانی است؛ idempotent.
  app.post('/billing/lifecycle/run', async (request, reply) => {
    if (!isPlatformKeyValid(deps.platformKey, request.headers['x-platform-key'])) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'دسترسی ادمین پلتفرم لازم است.' } });
    }
    const body = z
      .object({ limit: z.coerce.number().int().min(1).max(1000).optional() })
      .optional()
      .parse(request.body ?? undefined);
    return evaluateDueSubscriptions(
      { subscriptionRepository: deps.subscriptionRepository, clock: deps.clock },
      body?.limit !== undefined ? { limit: body.limit } : {},
    );
  });

  app.post('/organizations/:organizationId/subscription/events', async (request, reply) => {
    const params = organizationParamsSchema.parse(request.params);
    const body = subscriptionEventSchema.parse(request.body);
    const subscription = await deps.subscriptionRepository.findByOrganization(
      params.organizationId,
    );
    if (subscription === null) {
      return reply.status(404).send({ error: { code: 'SUBSCRIPTION_NOT_FOUND', message: 'اشتراک یافت نشد.' } });
    }
    const eventInput: {
      subscriptionId: string;
      event: typeof body.event;
      billingCycle?: 'monthly' | 'yearly';
    } = {
      subscriptionId: subscription.id,
      event: body.event,
    };
    if (body.billingCycle !== undefined) eventInput.billingCycle = body.billingCycle;
    const result = await handleSubscriptionEvent(
      {
        subscriptionRepository: deps.subscriptionRepository,
        clock: deps.clock,
      },
      eventInput,
    );
    return reply.status(200).send(result);
  });

  app.post('/organizations/:organizationId/subscription/cancel', async (request, reply) => {
    const params = organizationParamsSchema.parse(request.params);
    const subscription = await deps.subscriptionRepository.findByOrganization(
      params.organizationId,
    );
    if (subscription === null) {
      return reply.status(404).send({ error: { code: 'SUBSCRIPTION_NOT_FOUND', message: 'اشتراک یافت نشد.' } });
    }
    const body = z
      .object({ atPeriodEnd: z.coerce.boolean().optional() })
      .optional()
      .parse(request.body ?? undefined);
    const result = await cancelSubscription(
      {
        subscriptionRepository: deps.subscriptionRepository,
        clock: deps.clock,
      },
      {
        subscriptionId: subscription.id,
        ...(body?.atPeriodEnd !== undefined ? { atPeriodEnd: body.atPeriodEnd } : {}),
      },
    );
    return reply.status(200).send(result);
  });

  app.post('/organizations/:organizationId/subscription/reactivate', async (request, reply) => {
    const params = organizationParamsSchema.parse(request.params);
    const body = reactivateSchema.parse(request.body);
    const subscription = await deps.subscriptionRepository.findByOrganization(
      params.organizationId,
    );
    if (subscription === null) {
      return reply.status(404).send({ error: { code: 'SUBSCRIPTION_NOT_FOUND', message: 'اشتراک یافت نشد.' } });
    }
    const reactivateInput: ReactivateSubscriptionInput = {
      subscriptionId: subscription.id,
    };
    if (body.billingCycle !== undefined) reactivateInput.billingCycle = body.billingCycle;
    const result = await reactivateSubscription(
      {
        subscriptionRepository: deps.subscriptionRepository,
        clock: deps.clock,
      },
      reactivateInput,
    );
    return reply.status(200).send(result);
  });

  // تغییر پلن با محاسبه مابه‌التفاوت (ارتقا/تنزل وسط دوره).
  app.post('/organizations/:organizationId/subscription/change-plan', async (request) => {
    const params = organizationParamsSchema.parse(request.params);
    const body = z.object({ planId: z.string().uuid() }).parse(request.body);
    return changePlan(
      {
        subscriptionRepository: deps.subscriptionRepository,
        planRepository: deps.planRepository,
        invoiceRepository: deps.invoiceRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      { organizationId: params.organizationId, newPlanId: body.planId },
    );
  });

  // دور تمدید: یادآوری پایان trial/دوره، صدور فاکتور دورهٔ بعد، نهایی‌سازی لغو در پایان دوره.
  app.post('/billing/renewals/run', async (request, reply) => {
    if (!isPlatformKeyValid(deps.platformKey, request.headers['x-platform-key'])) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'دسترسی ادمین پلتفرم لازم است.' } });
    }
    const body = z
      .object({
        limit: z.coerce.number().int().min(1).max(1000).optional(),
        reminderDays: z.coerce.number().int().min(0).max(60).optional(),
      })
      .optional()
      .parse(request.body ?? undefined);
    return runSubscriptionRenewals(
      {
        subscriptionRepository: deps.subscriptionRepository,
        planRepository: deps.planRepository,
        invoiceRepository: deps.invoiceRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
        ...(deps.notifications !== undefined ? { notifications: deps.notifications } : {}),
        ...(deps.outbox !== undefined ? { outbox: deps.outbox } : {}),
      },
      {
        ...(body?.limit !== undefined ? { limit: body.limit } : {}),
        ...(body?.reminderDays !== undefined ? { reminderDays: body.reminderDays } : {}),
      },
    );
  });

  // تلاش مجدد خودکار برای پرداخت‌های ناموفق (ops با کلید ادمین پلتفرم).
  app.post('/billing/payments/retry', async (request, reply) => {
    if (!isPlatformKeyValid(deps.platformKey, request.headers['x-platform-key'])) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'دسترسی ادمین پلتفرم لازم است.' } });
    }
    const body = z
      .object({
        limit: z.coerce.number().int().min(1).max(200).optional(),
        maxAttempts: z.coerce.number().int().min(1).max(10).optional(),
      })
      .optional()
      .parse(request.body ?? undefined);
    return retryFailedPaymentsUseCase(
      {
        paymentRepository: deps.paymentRepository,
        invoiceRepository: deps.invoiceRepository,
        paymentGateway: deps.paymentGateway,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        ...(body?.limit !== undefined ? { limit: body.limit } : {}),
        ...(body?.maxAttempts !== undefined ? { maxAttempts: body.maxAttempts } : {}),
      },
    );
  });

  // گزارش درآمد پلتفرم: MRR/ARR/دریافتی/معوق برای ادمین پلتفرم.
  app.get('/billing/revenue', async (request, reply) => {
    if (!isPlatformKeyValid(deps.platformKey, request.headers['x-platform-key'])) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'دسترسی ادمین پلتفرم لازم است.' } });
    }
    const query = z
      .object({
        from: z.coerce.date().optional(),
        to: z.coerce.date().optional(),
      })
      .parse(request.query);
    return getRevenueReport(
      {
        subscriptionRepository: deps.subscriptionRepository,
        planRepository: deps.planRepository,
        invoiceRepository: deps.invoiceRepository,
        clock: deps.clock,
      },
      {
        ...(query.from !== undefined ? { from: query.from } : {}),
        ...(query.to !== undefined ? { to: query.to } : {}),
      },
    );
  });

  // زمان‌بندی قیمت پلن: قیمت جدید از effectiveAt اعمال می‌شود (فقط ادمین پلتفرم).
  app.post('/plans/:id/price-schedule', async (request, reply) => {
    if (!isPlatformKeyValid(deps.platformKey, request.headers['x-platform-key'])) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'دسترسی ادمین پلتفرم لازم است.' } });
    }
    const params = idParamsSchema.parse(request.params);
    const body = z
      .object({
        priceRial: z.coerce.number().int().nonnegative(),
        effectiveAt: z.coerce.date(),
      })
      .parse(request.body);
    const plan = await schedulePlanPriceChange(
      { planRepository: deps.planRepository, clock: deps.clock },
      { planId: params.id, newPriceRial: body.priceRial, effectiveAt: body.effectiveAt },
    );
    return reply.status(200).send({ plan });
  });

  // --- فاکتور‌ها ---

  app.post('/invoices', async (request) => {
    const body = issueInvoiceSchema.parse(request.body);
    return issueInvoiceUseCase(
      {
        invoiceRepository: deps.invoiceRepository,
        subscriptionRepository: deps.subscriptionRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: body.organizationId,
        subscriptionId: body.subscriptionId,
        amountRial: body.amountRial,
        dueAt: body.dueAt ? new Date(body.dueAt) : null,
      },
    );
  });

  app.get('/invoices', async (request) => {
    const query = z
      .object({
        organizationId: z.string(),
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const invoices = await listInvoices({ invoiceRepository: deps.invoiceRepository }, query.organizationId);
    if (query.limit === undefined && query.offset === undefined) {
      return invoices;
    }
    const start = query.offset ?? 0;
    return invoices.slice(start, start + (query.limit ?? 100));
  });

  app.get('/invoices/:id', async (request) => {
    const params = idParamsSchema.parse(request.params);
    return getInvoice({ invoiceRepository: deps.invoiceRepository }, params.id);
  });

  app.post('/invoices/:id/pay', async (request, reply) => {
    const params = idParamsSchema.parse(request.params);
    const invoice = await deps.invoiceRepository.findById(params.id);
    if (invoice === null) {
      return reply.status(404).send({ error: { code: 'INVOICE_NOT_FOUND', message: 'فاکتور یافت نشد.' } });
    }
    return initiatePaymentUseCase(
      {
        invoiceRepository: deps.invoiceRepository,
        paymentRepository: deps.paymentRepository,
        paymentGateway: deps.paymentGateway,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      { invoiceId: params.id },
    );
  });

  app.post('/payments/callback', async (request) => {
    const body = paymentCallbackSchema.parse(request.body);
    return handlePaymentCallbackUseCase(
      {
        invoiceRepository: deps.invoiceRepository,
        paymentRepository: deps.paymentRepository,
        subscriptionRepository: deps.subscriptionRepository,
        paymentGateway: deps.paymentGateway,
        clock: deps.clock,
      },
      { gatewayRef: body.gatewayRef },
    );
  });

  app.post('/invoices/:id/void', async (request, reply) => {
    const params = idParamsSchema.parse(request.params);
    const invoice = await deps.invoiceRepository.findById(params.id);
    if (invoice === null) {
      return reply.status(404).send({ error: { code: 'INVOICE_NOT_FOUND', message: 'فاکتور یافت نشد.' } });
    }
    return voidInvoiceUseCase(
      { invoiceRepository: deps.invoiceRepository },
      { id: params.id },
    );
  });
}
