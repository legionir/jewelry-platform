/**
 * تست‌های دور خودکار بیلینگ: یادآوری واقعی (اعلان + outbox)، تلاش مجدد
 * پرداخت ناموفق، و اعمال خودکار قیمت زمان‌بندی‌شده در یک چرخه.
 */
import { describe, expect, it } from 'vitest';
import {
  FakePaymentGateway,
  InMemoryInvoiceRepository,
  InMemoryPaymentRepository,
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
} from './infrastructure/in-memory.repositories.js';
import { InMemoryOutboxRepository } from '../outbox/infrastructure/in-memory.repositories.js';
import { InMemoryNotificationRepository } from '../notifications/infrastructure/in-memory.repositories.js';
import { FakeNotificationProvider } from '../notifications/infrastructure/fake-notification-provider.js';
import { createPlanUseCase } from './application/create-plan.js';
import { createSubscriptionUseCase } from './application/create-subscription.js';
import { runBillingCycle } from './application/billing-cycle.js';
import { schedulePlanPriceChange } from './application/plan-price-schedule.js';
import { issueInvoiceUseCase } from './application/issue-invoice.js';
import { initiatePaymentUseCase } from './application/initiate-payment.js';
import { handlePaymentCallbackUseCase } from './application/handle-payment-callback.js';
import { markOverdue } from './domain/invoice.js';
import { uuidGenerator, type Clock } from './application/ports.js';

const DAY = 24 * 60 * 60 * 1000;

function clockAt(iso: string): Clock & { set(value: string): void } {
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
  const outboxRepository = new InMemoryOutboxRepository();
  const provider = new FakeNotificationProvider();
  const gateway = new FakePaymentGateway();
  const clock = clockAt(start);
  const plan = await createPlanUseCase(
    { planRepository, idGenerator: uuidGenerator, clock },
    { code: 'basic', name: 'پایه', priceRial: 1_000_000, billingCycle: 'monthly', trialDays: 14 },
  );
  const deps = {
    planRepository,
    subscriptionRepository,
    invoiceRepository,
    paymentRepository,
    paymentGateway: gateway,
    clock,
    idGenerator: uuidGenerator,
    notifications: { notificationRepository, provider },
    outbox: { outboxRepository },
  };
  return { ...deps, notificationRepository, outboxRepository, gateway, clock, plan };
}


describe('دور خودکار بیلینگ', () => {
  it('یادآوری trial را یک‌بار به اعلان و outbox می‌فرستد و اجرای بعدی تکرار نمی‌کند', async () => {
    const s = await setup();
    await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-1', planId: s.plan.id, startAsTrial: true },
    );
    s.clock.set('2026-06-10T00:00:00Z'); // ۵ روز تا پایان trial (14 روز از 1 ژوئن)
    const first = await runBillingCycle(s, { renewals: { reminderDays: 7 } });
    expect(first.renewals.reminders).toHaveLength(1);
    const reminder = first.renewals.reminders[0]!;
    expect(reminder.kind).toBe('trial_ending');
    expect(reminder.notificationId).toBeTruthy();
    expect(reminder.outboxMessageId).toBeTruthy();
    expect(first.retries.evaluated).toBe(0);

    const pending = await s.outboxRepository.listPending({ limit: 10, offset: 0 });
    expect(pending.total).toBe(1);
    expect(pending.items[0]?.topic).toBe('billing.reminder');
    expect(pending.items[0]?.organizationId).toBe('org-1');
    expect((pending.items[0]?.payload as Record<string, unknown>).kind).toBe('trial_ending');
    expect((pending.items[0]?.payload as Record<string, unknown>).subscriptionId).toBe(reminder.subscriptionId);

    const second = await runBillingCycle(s, { renewals: { reminderDays: 7 } });
    expect(second.renewals.reminders[0]?.notificationId).toBe(reminder.notificationId);
    expect(second.renewals.reminders[0]?.outboxMessageId).toBeNull();
    expect((await s.outboxRepository.listPending({ limit: 10, offset: 0 })).total).toBe(1);
    expect((await s.notificationRepository.list('org-1', { limit: 10, offset: 0 })).total).toBe(1);
  });

  it('پرداخت ناموفق را در همان دور خودکار دوباره تلاش می‌کند', async () => {
    const s = await setup();
    const subscription = await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-2', planId: s.plan.id, startAsTrial: false },
    );
    const invoice = await issueInvoiceUseCase(
      { invoiceRepository: s.invoiceRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-2', subscriptionId: subscription.id, amountRial: 1_000_000, dueAt: new Date(s.clock.now().getTime() + DAY) },
    );
    const overdue = markOverdue(invoice, invoice);
    await s.invoiceRepository.update(overdue);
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

    const cycle = await runBillingCycle(s);
    expect(cycle.retries.evaluated).toBe(1);
    expect(cycle.retries.retried).toHaveLength(1);
    expect(cycle.retries.retried[0]?.invoiceId).toBe(invoice.id);
    const payments = await s.paymentRepository.findByInvoice(invoice.id);
    expect(payments.map((p) => p.status).sort()).toEqual(['failed', 'initiated']);
  });

  it('قیمت زمان‌بندی‌شده را در بسبب رسیدن تاریخ اعتبار خودکار اعمال و فاکتور بعدی را با قیمت جدید صادر می‌کند', async () => {
    const s = await setup('2026-06-01T00:00:00Z');
    const subscription = await createSubscriptionUseCase(
      { planRepository: s.planRepository, subscriptionRepository: s.subscriptionRepository, idGenerator: uuidGenerator, clock: s.clock },
      { organizationId: 'org-3', planId: s.plan.id, startAsTrial: false },
    );
    await schedulePlanPriceChange(
      { planRepository: s.planRepository, clock: s.clock },
      { planId: s.plan.id, newPriceRial: 1_500_000, effectiveAt: new Date('2026-06-20T00:00:00Z') },
    );

    // پیش از تاریخ اعتبار: قیمت تغییر نمی‌کند.
    s.clock.set('2026-06-18T00:00:00Z');
    const early = await runBillingCycle(s);
    expect(early.renewals.pricesApplied).toHaveLength(0);
    expect((await s.planRepository.findById(s.plan.id))?.priceRial).toBe(1_000_000);

    // در تاریخ اعتبار: اعمال خودکار قیمت.
    s.clock.set('2026-06-20T00:00:00Z');
    const due = await runBillingCycle(s);
    expect(due.renewals.pricesApplied).toHaveLength(1);
    expect(due.renewals.pricesApplied[0]?.newPriceRial).toBe(1_500_000);
    const plan = await s.planRepository.findById(s.plan.id);
    expect(plan?.priceRial).toBe(1_500_000);
    expect(plan?.pendingPriceRial ?? null).toBeNull();

    // ۷ روز پیش از پایان دوره (1 ژوئیه): فاکتور تمدید با قیمت جدید صادر می‌شود.
    s.clock.set('2026-06-25T00:00:00Z');
    const renewal = await runBillingCycle(s);
    expect(renewal.renewals.invoicesIssued).toHaveLength(1);
    expect(renewal.renewals.invoicesIssued[0]?.amountRial).toBe(1_500_000);
    const sub = await s.subscriptionRepository.findById(subscription.id);
    expect(sub?.priceRial).toBe(1_500_000);
  });
});
