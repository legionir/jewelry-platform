/**
 * Billing context — گزارش درآمد پلتفرم (MRR/ARR/دریافتی/معوق).
 *
 * - MRR: مجموع درآمد ماهانهٔ اشتراک‌های active (پلن سالانه تقسیم بر ۱۲).
 * - collectedRial: فاکتورهای paid با paidAt در بازهٔ [from, to).
 * - outstandingRial: فاکتورهای issued/overdue (طلب باز پلتفرم).
 */

import type { Clock, InvoiceRepository, PlanRepository, SubscriptionRepository } from './ports.js';

const MAX_SUBSCRIPTIONS = 10000;

export interface RevenueReportDeps {
  subscriptionRepository: SubscriptionRepository;
  planRepository: PlanRepository;
  invoiceRepository: InvoiceRepository;
  clock: Clock;
}

export interface RevenueReportInput {
  from?: Date;
  to?: Date;
}

export interface RevenueReportOutput {
  from: Date;
  to: Date;
  mrrRial: number;
  arrRial: number;
  collectedRial: number;
  outstandingRial: number;
  overdueCount: number;
  counts: {
    active: number;
    trial: number;
    pastDue: number;
    grace: number;
    suspended: number;
    canceled: number;
    expired: number;
  };
}

export async function getRevenueReport(
  deps: RevenueReportDeps,
  input: RevenueReportInput = {},
): Promise<RevenueReportOutput> {
  const now = deps.clock.now();
  const to = input.to ?? new Date(now.getTime() + 1);
  const from = input.from ?? new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));

  const plans = await deps.planRepository.list();
  const planById = new Map(plans.map((plan) => [plan.id, plan]));

  const subscriptions = await deps.subscriptionRepository.listByStatuses(
    ['active', 'trial', 'grace', 'past_due', 'suspended', 'canceled', 'expired'],
    MAX_SUBSCRIPTIONS,
  );
  const counts = { active: 0, trial: 0, pastDue: 0, grace: 0, suspended: 0, canceled: 0, expired: 0 };
  let mrrRial = 0;

  for (const subscription of subscriptions) {
    switch (subscription.status) {
      case 'active': {
        counts.active += 1;
        const plan = planById.get(subscription.planId);
        const price = subscription.priceRial ?? plan?.priceRial ?? 0;
        const monthly = plan?.billingCycle === 'yearly' ? Math.round(price / 12) : price;
        mrrRial += monthly;
        break;
      }
      case 'trial':
        counts.trial += 1;
        break;
      case 'past_due':
        counts.pastDue += 1;
        break;
      case 'grace':
        counts.grace += 1;
        break;
      case 'suspended':
        counts.suspended += 1;
        break;
      case 'canceled':
        counts.canceled += 1;
        break;
      case 'expired':
        counts.expired += 1;
        break;
    }
  }

  const invoices = await deps.invoiceRepository.listForRevenueReport(from, to);
  let collectedRial = 0;
  let outstandingRial = 0;
  let overdueCount = 0;
  for (const invoice of invoices) {
    if (invoice.status === 'paid') {
      collectedRial += invoice.amountRial;
    } else if (invoice.status === 'issued' || invoice.status === 'overdue') {
      outstandingRial += invoice.amountRial;
      if (
        invoice.status === 'overdue' ||
        (invoice.dueAt !== null && invoice.dueAt.getTime() < now.getTime())
      ) {
        overdueCount += 1;
      }
    }
  }

  return {
    from,
    to,
    mrrRial,
    arrRial: mrrRial * 12,
    collectedRial,
    outstandingRial,
    overdueCount,
    counts,
  };
}
