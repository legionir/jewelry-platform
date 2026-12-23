/**
 * Billing context — use case «تغییر پلن با محاسبه مابه‌التفاوت».
 *
 * - در دورهٔ active، اعتبار باقی‌ماندهٔ پلن فعلی و بدهی باقی‌ماندهٔ پلن جدید
 *   به نسبت روزهای باقی‌مانده محاسبه می‌شود؛ فقط مابه‌التفاوت مثبت فاکتور
 *   می‌شود (ارتقا). در تنزل، مابه‌التفاوت به دورهٔ بعد منتقل نمی‌شود و فقط
 *   پلن عوض می‌شود.
 * - در trial تغییری در مبلغ نیست و فقط پلن اشتراک عوض می‌شود.
 * - قیمت پلن جدید در لحظهٔ تغییر قفل می‌شود (priceRial روی اشتراک).
 */

import {
  PlanNotFoundError,
  PlanInactiveError,
  SubscriptionNotFoundError,
  PlanChangeNotAllowedError,
} from '../domain/errors.js';
import type { SubscriptionStatus } from '../domain/subscription.js';
import type {
  Clock,
  IdGenerator,
  InvoiceRepository,
  PlanRepository,
  SubscriptionRepository,
} from './ports.js';
import { issueInvoiceUseCase } from './issue-invoice.js';

const ALLOWED_STATUSES: readonly SubscriptionStatus[] = ['trial', 'active', 'past_due', 'grace'];
const DUE_DAYS = 3;

export interface ChangePlanDeps {
  subscriptionRepository: SubscriptionRepository;
  planRepository: PlanRepository;
  invoiceRepository: InvoiceRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

export interface ChangePlanInput {
  organizationId: string;
  newPlanId: string;
}

export interface ChangePlanOutput {
  subscription: {
    id: string;
    organizationId: string;
    planId: string;
    status: SubscriptionStatus;
    priceRial: number | null;
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
    updatedAt: Date;
  };
  proration: {
    creditRial: number;
    chargeRial: number;
    amountDueRial: number;
  };
  invoice: { id: string; number: string; amountRial: number } | null;
}

export async function changePlan(
  deps: ChangePlanDeps,
  input: ChangePlanInput,
): Promise<ChangePlanOutput> {
  const subscription = await deps.subscriptionRepository.findByOrganization(input.organizationId);
  if (subscription === null) {
    throw new SubscriptionNotFoundError(input.organizationId);
  }
  if (!ALLOWED_STATUSES.includes(subscription.status)) {
    throw new PlanChangeNotAllowedError(
      `تغییر پلن در وضعیت ${subscription.status} مجاز نیست؛ ابتدا اشتراک را فعال کنید.`,
    );
  }
  if (subscription.planId === input.newPlanId) {
    throw new PlanChangeNotAllowedError('اشتراک همین حالا روی این پلن است.');
  }
  const newPlan = await deps.planRepository.findById(input.newPlanId);
  if (newPlan === null) throw new PlanNotFoundError(input.newPlanId);
  if (!newPlan.isActive) throw new PlanInactiveError(newPlan.code);
  const oldPlan = await deps.planRepository.findById(subscription.planId);

  const now = deps.clock.now();
  let creditRial = 0;
  let chargeRial = 0;

  if (
    subscription.status === 'active' &&
    subscription.currentPeriodStart !== null &&
    subscription.currentPeriodEnd !== null
  ) {
    const start = subscription.currentPeriodStart.getTime();
    const end = subscription.currentPeriodEnd.getTime();
    const total = end - start;
    if (total > 0 && end > now.getTime()) {
      const remaining = end - now.getTime();
      const oldPrice = subscription.priceRial ?? oldPlan?.priceRial ?? 0;
      creditRial = Math.round((oldPrice * remaining) / total);
      chargeRial = Math.round((newPlan.priceRial * remaining) / total);
    }
  }

  const amountDueRial = Math.max(0, chargeRial - creditRial);
  let invoice: ChangePlanOutput['invoice'] = null;
  if (amountDueRial > 0) {
    const dueAt = new Date(now.getTime() + DUE_DAYS * 24 * 60 * 60 * 1000);
    const issued = await issueInvoiceUseCase(
      {
        invoiceRepository: deps.invoiceRepository,
        subscriptionRepository: deps.subscriptionRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: subscription.organizationId,
        subscriptionId: subscription.id,
        amountRial: amountDueRial,
        dueAt,
      },
    );
    invoice = { id: issued.id, number: issued.number, amountRial: issued.amountRial };
  }

  const saved = await deps.subscriptionRepository.update({
    ...subscription,
    planId: newPlan.id,
    priceRial: newPlan.priceRial,
    updatedAt: now,
  });

  return {
    subscription: {
      id: saved.id,
      organizationId: saved.organizationId,
      planId: saved.planId,
      status: saved.status,
      priceRial: saved.priceRial ?? null,
      currentPeriodStart: saved.currentPeriodStart,
      currentPeriodEnd: saved.currentPeriodEnd,
      updatedAt: saved.updatedAt,
    },
    proration: { creditRial, chargeRial, amountDueRial },
    invoice,
  };
}
