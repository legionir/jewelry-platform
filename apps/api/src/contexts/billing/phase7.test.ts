/**
 * تست‌های فاز ۷ (زنجیره درآمد اشتراک): تغییر پلن با مابه‌التفاوت، لغو در پایان
 * دوره، دور تمدید (یادآوری + فاکتور دورهٔ بعد)، گزارش درآمد و شروع خودکار trial.
 */

import { describe, expect, it } from 'vitest';
import {
  InMemoryInvoiceRepository,
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
} from './infrastructure/in-memory.repositories.js';
import { createPlanUseCase } from './application/create-plan.js';
import { createSubscriptionUseCase } from './application/create-subscription.js';
import { changePlan } from './application/change-plan.js';
import { cancelSubscription } from './application/cancel-subscription.js';
import { runSubscriptionRenewals } from './application/run-renewals.js';
import { getRevenueReport } from './application/revenue-report.js';
import { evaluateLifecycle } from './domain/lifecycle.js';
import { uuidGenerator, type Clock } from './application/ports.js';
import { PlanChangeNotAllowedError } from './domain/errors.js';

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

async function setup() {
  const planRepository = new InMemoryPlanRepository();
  const subscriptionRepository = new InMemorySubscriptionRepository();
  const invoiceRepository = new InMemoryInvoiceRepository();
  const clock = clockAt('2026-06-01T00:00:00Z');
  const base = { planRepository, idGenerator: uuidGenerator, clock };
  const basic = await createPlanUseCase(base, {
    code: 'basic', name: 'پایه', priceRial: 1_000_000, billingCycle: 'monthly', trialDays: 14,
  });
  const pro = await createPlanUseCase(base, {
    code: 'pro', name: 'حرفه‌ای', priceRial: 3_000_000, billingCycle: 'monthly', trialDays: 14,
  });
  const yearly = await createPlanUseCase(base, {
    code: 'yearly', name: 'سالانه', priceRial: 12_000_000, billingCycle: 'yearly', trialDays: 0,
  });
  const longTrial = await createPlanUseCase(base, {
    code: 'long-trial', name: 'آزمایشی', priceRial: 1_000_000, billingCycle: 'monthly', trialDays: 28,
  });
  return { planRepository, subscriptionRepository, invoiceRepository, clock, basic, pro, yearly, longTrial };
}

describe('changePlan', () => {
  it('ارتقای وسط دوره فقط مابه‌التفاوت باقی‌مانده را فاکتور می‌کند', async () => {
    const s = await setup();
    const created = await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-1', planId: s.basic.id, startAsTrial: false },
    );
    s.clock.set('2026-06-16T00:00:00Z'); // نیمهٔ دوره ۳۰روزه باقی مانده
    const result = await changePlan(
      { ...s, idGenerator: uuidGenerator },
      { organizationId: 'org-1', newPlanId: s.pro.id },
    );
    expect(result.subscription.planId).toBe(s.pro.id);
    expect(result.subscription.priceRial).toBe(3_000_000);
    expect(result.proration.creditRial).toBe(500_000);
    expect(result.proration.chargeRial).toBe(1_500_000);
    expect(result.proration.amountDueRial).toBe(1_000_000);
    expect(result.invoice?.amountRial).toBe(1_000_000);
    expect(created.status).toBe('active');
    const invoices = await s.invoiceRepository.findBySubscription(created.id);
    expect(invoices).toHaveLength(1);
    expect(invoices[0]?.status).toBe('issued');
  });

  it('تغییر پلن در trial بدون فاکتور است و تنزل مابه‌التفاوت منفی فاکتور نمی‌دهد', async () => {
    const s = await setup();
    await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-2', planId: s.pro.id, startAsTrial: true },
    );
    const duringTrial = await changePlan(
      { ...s, idGenerator: uuidGenerator },
      { organizationId: 'org-2', newPlanId: s.basic.id },
    );
    expect(duringTrial.proration.amountDueRial).toBe(0);
    expect(duringTrial.invoice).toBeNull();

    await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-3', planId: s.pro.id, startAsTrial: false },
    );
    const downgrade = await changePlan(
      { ...s, idGenerator: uuidGenerator },
      { organizationId: 'org-3', newPlanId: s.basic.id },
    );
    expect(downgrade.proration.amountDueRial).toBe(0);
    expect(downgrade.invoice).toBeNull();
  });

  it('تغییر به همان پلن یا از وضعیت canceled رد می‌شود', async () => {
    const s = await setup();
    await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-4', planId: s.basic.id, startAsTrial: true },
    );
    await expect(
      changePlan({ ...s, idGenerator: uuidGenerator }, { organizationId: 'org-4', newPlanId: s.basic.id }),
    ).rejects.toBeInstanceOf(PlanChangeNotAllowedError);
  });
});

describe('cancel at period end', () => {
  it('دسترسی تا پایان دوره باز می‌ماند و سپس canceled می‌شود', async () => {
    const s = await setup();
    const sub = await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-5', planId: s.basic.id, startAsTrial: false },
    );
    const canceled = await cancelSubscription(
      { subscriptionRepository: s.subscriptionRepository, clock: s.clock },
      { subscriptionId: sub.id, atPeriodEnd: true },
    );
    expect(canceled.status).toBe('active');
    expect(canceled.cancelAtPeriodEnd).toBe(true);

    const stored = await s.subscriptionRepository.findById(sub.id);
    const beforeEnd = evaluateLifecycle(stored!, new Date(s.clock.now().getTime() + 10 * DAY));
    expect(beforeEnd.changed).toBe(false);
    const afterEnd = evaluateLifecycle(stored!, new Date(s.clock.now().getTime() + 31 * DAY));
    expect(afterEnd.subscription.status).toBe('canceled');
    expect(afterEnd.events).toContain('CANCEL_REQUESTED');
  });
});

describe('runSubscriptionRenewals', () => {
  it('یادآوری پایان trial و فاکتور یک‌بارهٔ دورهٔ بعد', async () => {
    const s = await setup();
    const trial = await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-trial', planId: s.longTrial.id, startAsTrial: true },
    );
    const active = await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-active', planId: s.basic.id, startAsTrial: false },
    );
    s.clock.set('2026-06-26T00:00:00Z'); // ۵ روز به پایان trial و دوره مانده
    const deps = { ...s, idGenerator: uuidGenerator };
    const first = await runSubscriptionRenewals(deps, { reminderDays: 7 });
    const kinds = first.reminders.map((r) => `${r.organizationId}:${r.kind}`).sort();
    expect(kinds).toEqual(['org-active:renewal_due', 'org-trial:trial_ending']);
    expect(first.invoicesIssued).toHaveLength(1);
    expect(first.invoicesIssued[0]?.amountRial).toBe(1_000_000);

    const second = await runSubscriptionRenewals(deps, { reminderDays: 7 });
    expect(second.invoicesIssued).toHaveLength(0);
    expect(trial.status).toBe('trial');
    expect((await s.invoiceRepository.findBySubscription(active.id)).length).toBe(1);
  });

  it('اشتراک cancelAtPeriodEnd پس از پایان دوره canceled می‌شود', async () => {
    const s = await setup();
    const sub = await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-6', planId: s.basic.id, startAsTrial: false },
    );
    await cancelSubscription(
      { subscriptionRepository: s.subscriptionRepository, clock: s.clock },
      { subscriptionId: sub.id, atPeriodEnd: true },
    );
    s.clock.set('2026-07-02T00:00:00Z');
    const result = await runSubscriptionRenewals({ ...s, idGenerator: uuidGenerator }, { reminderDays: 7 });
    expect(result.canceled).toHaveLength(1);
    const stored = await s.subscriptionRepository.findById(sub.id);
    expect(stored?.status).toBe('canceled');
  });
});

describe('getRevenueReport', () => {
  it('MRR، ARR، دریافتی و معوق را محاسبه می‌کند', async () => {
    const s = await setup();
    const subMonthly = await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-a', planId: s.basic.id, startAsTrial: false },
    );
    await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-b', planId: s.yearly.id, startAsTrial: false },
    );
    const clock2 = clockAt('2026-06-10T00:00:00Z');
    await s.invoiceRepository.create({
      id: 'inv-paid', organizationId: 'org-a', subscriptionId: subMonthly.id, number: 'INV-2026-0001',
      amountRial: 500_000, status: 'paid', issuedAt: new Date('2026-06-05T00:00:00Z'),
      dueAt: new Date('2026-06-07T00:00:00Z'), paidAt: new Date('2026-06-06T00:00:00Z'),
      paymentId: 'pay-1', createdAt: new Date('2026-06-05T00:00:00Z'), updatedAt: new Date('2026-06-06T00:00:00Z'),
    });
    await s.invoiceRepository.create({
      id: 'inv-open', organizationId: 'org-a', subscriptionId: subMonthly.id, number: 'INV-2026-0002',
      amountRial: 300_000, status: 'issued', issuedAt: new Date('2026-06-05T00:00:00Z'),
      dueAt: new Date('2026-06-20T00:00:00Z'), paidAt: null, paymentId: null,
      createdAt: new Date('2026-06-05T00:00:00Z'), updatedAt: new Date('2026-06-05T00:00:00Z'),
    });
    const report = await getRevenueReport(
      { subscriptionRepository: s.subscriptionRepository, planRepository: s.planRepository, invoiceRepository: s.invoiceRepository, clock: clock2 },
      { from: new Date('2026-06-01T00:00:00Z'), to: new Date('2026-07-01T00:00:00Z') },
    );
    expect(report.mrrRial).toBe(2_000_000);
    expect(report.arrRial).toBe(24_000_000);
    expect(report.collectedRial).toBe(500_000);
    expect(report.outstandingRial).toBe(300_000);
    expect(report.counts.active).toBe(2);
  });
});
