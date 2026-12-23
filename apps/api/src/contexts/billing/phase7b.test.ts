/**
 * تست‌های تکمیلی فاز ۷: فاکتور معوق، تحویل یادآوری‌ها به اعلان، تلاش مجدد
 * پرداخت ناموفق، زمان‌بندی قیمت پلن، و مسیر HTTP ایجاد/فیلتر اعلان.
 */

import { describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import {
  InMemoryInvoiceRepository,
  InMemoryPaymentRepository,
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
  FakePaymentGateway,
} from './infrastructure/in-memory.repositories.js';
import { registerBillingRoutes } from './presentation/billing.routes.js';
import { registerNotificationRoutes } from '../notifications/presentation/notification.routes.js';
import { InMemoryNotificationRepository } from '../notifications/infrastructure/in-memory.repositories.js';
import { FakeNotificationProvider } from '../notifications/infrastructure/fake-notification-provider.js';
import { createPlanUseCase } from './application/create-plan.js';
import { createSubscriptionUseCase } from './application/create-subscription.js';
import { issueInvoiceUseCase } from './application/issue-invoice.js';
import { initiatePaymentUseCase } from './application/initiate-payment.js';
import { handlePaymentCallbackUseCase } from './application/handle-payment-callback.js';
import { voidInvoiceUseCase } from './application/void-invoice.js';
import { runSubscriptionRenewals } from './application/run-renewals.js';
import { retryFailedPaymentsUseCase } from './application/retry-failed-payments.js';
import {
  applyDuePlanPriceChanges,
  schedulePlanPriceChange,
} from './application/plan-price-schedule.js';
import { markOverdue } from './domain/invoice.js';
import { uuidGenerator, type Clock } from './application/ports.js';

const DAY = 24 * 60 * 60 * 1000;

function clockAt(iso: string): Clock & { set(iso: string): void } {
  let current = new Date(iso).getTime();
  return {
    now: () => new Date(current),
    set: (value: string) => {
      current = new Date(value).getTime();
    },
  };
}

async function setup(start = '2026-06-01T00:00:00Z') {
  const planRepository = new InMemoryPlanRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  const invoiceRepository = new InMemoryInvoiceRepository();
  const paymentRepository = new InMemoryPaymentRepository();
  const notificationRepository = new InMemoryNotificationRepository();
  const provider = new FakeNotificationProvider();
  const gateway = new FakePaymentGateway();
  const clock = clockAt(start);
  const plan = await createPlanUseCase(
    { planRepository, idGenerator: uuidGenerator, clock },
    { code: 'basic', name: 'پایه', priceRial: 1_000_000, billingCycle: 'monthly', trialDays: 14 },
  );
  return {
    planRepository,
    subscriptionRepository,
    invoiceRepository,
    paymentRepository,
    notificationRepository,
    provider,
    gateway,
    clock,
    plan,
  };
}

type Fixture = Awaited<ReturnType<typeof setup>>;

async function activeSubscriptionWithOverdueInvoice(s: Fixture) {
  const subscription = await createSubscriptionUseCase(
    { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
    { organizationId: 'org-1', planId: s.plan.id, startAsTrial: false },
  );
  const invoice = await issueInvoiceUseCase(
    { invoiceRepository: s.invoiceRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
    { organizationId: 'org-1', subscriptionId: subscription.id, amountRial: 1_000_000, dueAt: new Date(s.clock.now().getTime() + DAY) },
  );
  const overdue = markOverdue({ id: invoice.id }, invoice);
  await s.invoiceRepository.update(overdue);
  return { subscription, invoice: overdue };
}

describe('فاکتور overdue', () => {
  it('overdue قابل پرداخت است و callback موفق آن را paid می‌کند', async () => {
    const s = await setup();
    const { invoice, subscription } = await activeSubscriptionWithOverdueInvoice(s);
    const initiated = await initiatePaymentUseCase(
      { invoiceRepository: s.invoiceRepository, paymentRepository: s.paymentRepository, paymentGateway: s.gateway, idGenerator: uuidGenerator, clock: s.clock },
      { invoiceId: invoice.id },
    );
    expect(initiated.idempotent).toBe(false);
    const callback = await handlePaymentCallbackUseCase(
      { invoiceRepository: s.invoiceRepository, paymentRepository: s.paymentRepository, subscriptionRepository: s.subscriptionRepository, paymentGateway: s.gateway, clock: s.clock },
      { gatewayRef: initiated.gatewayRef },
    );
    expect(callback.succeeded).toBe(true);
    expect((await s.invoiceRepository.findById(invoice.id))?.status).toBe('paid');
    expect((await s.subscriptionRepository.findById(subscription.id))?.status).toBe('active');
  });

  it('overdue قابل لغو است و draft/paid/void همچنان رد می‌شوند', async () => {
    const s = await setup();
    const { invoice } = await activeSubscriptionWithOverdueInvoice(s);
    const voided = await voidInvoiceUseCase(
      { invoiceRepository: s.invoiceRepository },
      { id: invoice.id },
    );
    expect(voided.status).toBe('void');
    await expect(
      initiatePaymentUseCase(
        { invoiceRepository: s.invoiceRepository, paymentRepository: s.paymentRepository, paymentGateway: s.gateway, idGenerator: uuidGenerator, clock: s.clock },
        { invoiceId: invoice.id },
      ),
    ).rejects.toThrow();
  });
});

describe('تحویل یادآوری‌ها به اعلان', () => {
  it('یادآوری پایان trial یک اعلان سازمانی می‌سازد و اجرای دوباره تکرار نمی‌کند', async () => {
    const s = await setup();
    await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-trial', planId: s.plan.id, startAsTrial: true },
    );
    s.clock.set('2026-06-10T00:00:00Z');
    const deps = {
      subscriptionRepository: s.subscriptionRepository,
      planRepository: s.planRepository,
      invoiceRepository: s.invoiceRepository,
      clock: s.clock,
      idGenerator: uuidGenerator,
      notifications: { notificationRepository: s.notificationRepository, provider: s.provider },
    };
    const first = await runSubscriptionRenewals(deps, { reminderDays: 7 });
    expect(first.reminders).toHaveLength(1);
    expect(first.reminders[0]?.notificationId).toBeTruthy();
    const page = await s.notificationRepository.list('org-trial', { limit: 10, offset: 0 });
    expect(page.total).toBe(1);
    expect(page.items[0]?.type).toBe('billing.reminder');
    expect(page.items[0]?.userId).toBeNull();
    expect(page.items[0]?.title).toContain('پایان دورهٔ آزمایشی');

    const second = await runSubscriptionRenewals(deps, { reminderDays: 7 });
    expect(second.reminders[0]?.notificationId).toBe(first.reminders[0]?.notificationId);
    expect((await s.notificationRepository.list('org-trial', { limit: 10, offset: 0 })).total).toBe(1);
  });
});

describe('تلاش مجدد پرداخت ناموفق', () => {
  async function failedPayment(s: Fixture) {
    const { invoice } = await activeSubscriptionWithOverdueInvoice(s);
    const first = await initiatePaymentUseCase(
      { invoiceRepository: s.invoiceRepository, paymentRepository: s.paymentRepository, paymentGateway: s.gateway, idGenerator: uuidGenerator, clock: s.clock },
      { invoiceId: invoice.id },
    );
    s.gateway.setAlwaysFail(true);
    await handlePaymentCallbackUseCase(
      { invoiceRepository: s.invoiceRepository, paymentRepository: s.paymentRepository, subscriptionRepository: s.subscriptionRepository, paymentGateway: s.gateway, clock: s.clock },
      { gatewayRef: first.gatewayRef },
    );
    s.gateway.setAlwaysFail(false);
    return { invoice, first };
  }

  it('برای فاکتور open پرداخت initiated جدید می‌سازد و سپس skip می‌کند', async () => {
    const s = await setup();
    const { invoice, first } = await failedPayment(s);
    const deps = {
      paymentRepository: s.paymentRepository,
      invoiceRepository: s.invoiceRepository,
      paymentGateway: s.gateway,
      clock: s.clock,
      idGenerator: uuidGenerator,
    };
    const result = await retryFailedPaymentsUseCase(deps);
    expect(result.evaluated).toBe(1);
    expect(result.retried).toHaveLength(1);
    expect(result.retried[0]?.previousPaymentId).toBe(first.paymentId);
    const payments = await s.paymentRepository.findByInvoice(invoice.id);
    expect(payments.map((p) => p.status).sort()).toEqual(['failed', 'initiated']);

    // اکنون یک پرداخت initiated برای همان فاکتور هست → skip
    const again = await retryFailedPaymentsUseCase(deps);
    expect(again.retried).toHaveLength(0);
    expect(again.skipped[0]?.reason).toBe('already_pending');
  });

  it('پس از رسیدن به سقف تلاش، skip با attempts_exhausted', async () => {
    const s = await setup();
    await failedPayment(s);
    const result = await retryFailedPaymentsUseCase(
      {
        paymentRepository: s.paymentRepository,
        invoiceRepository: s.invoiceRepository,
        paymentGateway: s.gateway,
        clock: s.clock,
        idGenerator: uuidGenerator,
      },
      { maxAttempts: 1 },
    );
    expect(result.retried).toHaveLength(0);
    expect(result.skipped[0]?.reason).toBe('attempts_exhausted');
  });

  it('روت HTTP بدون کلید پلتفرم ۴۰۳ و با کلید، نتیجه را برمی‌گرداند', async () => {
    const s = await setup();
    await failedPayment(s);
    const app = Fastify();
    registerErrorHandler(app);
    registerBillingRoutes(app, {
      planRepository: s.planRepository,
      subscriptionRepository: s.subscriptionRepository,
      invoiceRepository: s.invoiceRepository,
      paymentRepository: s.paymentRepository,
      paymentGateway: s.gateway,
      clock: s.clock,
      idGenerator: uuidGenerator,
      platformKey: 'test-key',
    });
    await app.ready();
    try {
      const denied = await app.inject({ method: 'POST', url: '/billing/payments/retry', payload: {} });
      expect(denied.statusCode).toBe(403);
      const ok = await app.inject({
        method: 'POST',
        url: '/billing/payments/retry',
        headers: { 'x-platform-key': 'test-key' },
        payload: { maxAttempts: 3 },
      });
      expect(ok.statusCode).toBe(200);
      expect(ok.json().retried).toHaveLength(1);
    } finally {
      await app.close();
    }
  });
});

describe('زمان‌بندی قیمت پلن', () => {
  it('قیمت جدید از تاریخ اعتبار در دور تمدید اعمال می‌شود و قیمت قبلی تا آن لحظه می‌ماند', async () => {
    const s = await setup();
    const sub = await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-1', planId: s.plan.id, startAsTrial: false },
    );
    await expect(
      schedulePlanPriceChange(
        { planRepository: s.planRepository, clock: s.clock },
        { planId: s.plan.id, newPriceRial: 1_500_000, effectiveAt: new Date('2026-06-01T00:00:00Z') },
      ),
    ).rejects.toThrow();

    const scheduled = await schedulePlanPriceChange(
      { planRepository: s.planRepository, clock: s.clock },
      { planId: s.plan.id, newPriceRial: 1_500_000, effectiveAt: new Date('2026-06-20T00:00:00Z') },
    );
    expect(scheduled.priceRial).toBe(1_000_000);
    expect(scheduled.pendingPriceRial).toBe(1_500_000);

    s.clock.set('2026-06-27T00:00:00Z'); // ۳ روز به پایان دوره
    const before = await runSubscriptionRenewals(
      {
        subscriptionRepository: s.subscriptionRepository,
        planRepository: s.planRepository,
        invoiceRepository: s.invoiceRepository,
        clock: s.clock,
        idGenerator: uuidGenerator,
      },
      { reminderDays: 7 },
    );
    expect(before.pricesApplied.map((p) => p.planId)).toEqual([s.plan.id]);
    expect(before.invoicesIssued[0]?.amountRial).toBe(1_500_000);
    expect((await s.planRepository.findById(s.plan.id))?.priceRial).toBe(1_500_000);
    expect((await s.planRepository.findById(s.plan.id))?.pendingPriceRial).toBeNull();
    expect((await s.subscriptionRepository.findById(sub.id))?.priceRial).toBe(1_500_000);

    // اعمال دوباره چیزی برنمی‌گرداند
    expect(await applyDuePlanPriceChanges({ planRepository: s.planRepository }, s.clock.now())).toHaveLength(0);
  });
});

describe('اعلان‌ها: مسیر HTTP ایجاد و فیلتر broadcastOnly', () => {
  async function buildApp(): Promise<{ app: FastifyInstance; repository: InMemoryNotificationRepository }> {
    const repository = new InMemoryNotificationRepository();
    const app = Fastify();
    registerErrorHandler(app);
    registerNotificationRoutes(app, {
      notificationRepository: repository,
      provider: new FakeNotificationProvider(),
      clock: clockAt('2026-06-01T00:00:00Z'),
      idGenerator: uuidGenerator,
    });
    await app.ready();
    return { app, repository };
  }

  it('POST /notifications اعلان سازمانی می‌سازد و broadcastOnly فقط همان‌ها را برمی‌گرداند', async () => {
    const { app } = await buildApp();
    try {
      const headers = { 'x-organization-id': 'org-1', 'x-user-id': 'user-1' };
      const created = await app.inject({
        method: 'POST',
        url: '/notifications',
        headers,
        payload: { type: 'organization.announcement', body: 'جلسه فردا برگزار می‌شود.' },
      });
      expect(created.statusCode).toBe(201);
      expect(created.json().notification.title).toBe('اطلاعیه سازمان');
      expect(created.json().notification.userId).toBeNull();
      expect(created.json().notification.data.senderUserId).toBe('user-1');

      await app.inject({
        method: 'POST',
        url: '/notifications',
        headers,
        payload: { type: 'organization.announcement', body: 'پیام خصوصی', userId: 'user-1', title: 'خاص' },
      });

      const all = await app.inject({ method: 'GET', url: '/notifications', headers });
      expect(all.json().total).toBe(2);
      const broadcast = await app.inject({ method: 'GET', url: '/notifications?broadcastOnly=true', headers });
      expect(broadcast.json().total).toBe(1);
      expect(broadcast.json().items[0].body).toBe('جلسه فردا برگزار می‌شود.');
      const personal = await app.inject({ method: 'GET', url: '/notifications?userId=user-1', headers });
      expect(personal.json().total).toBe(1);

      const invalid = await app.inject({
        method: 'GET',
        url: '/notifications?broadcastOnly=true&userId=user-1',
        headers,
      });
      expect(invalid.statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });

  it('unreadOnly=false دیگر به true تفسیر نمی‌شود', async () => {
    const { app, repository } = await buildApp();
    try {
      const headers = { 'x-organization-id': 'org-1' };
      await app.inject({ method: 'POST', url: '/notifications', headers, payload: { type: 'organization.announcement', body: 'اول' } });
      await app.inject({ method: 'POST', url: '/notifications', headers, payload: { type: 'organization.announcement', body: 'دوم' } });
      const first = await app.inject({ method: 'GET', url: '/notifications', headers });
      const id = first.json().items[0].id as string;
      await app.inject({ method: 'POST', url: `/notifications/${id}/read`, headers });

      const unreadTrue = await app.inject({ method: 'GET', url: '/notifications?unreadOnly=true', headers });
      expect(unreadTrue.json().total).toBe(1);
      const unreadFalse = await app.inject({ method: 'GET', url: '/notifications?unreadOnly=false', headers });
      expect(unreadFalse.json().total).toBe(2);
      expect((await repository.list('org-1', { limit: 10, offset: 0 })).total).toBe(2);
    } finally {
      await app.close();
    }
  });
});
