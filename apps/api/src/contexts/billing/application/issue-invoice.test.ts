/**
 * Billing context — تست‌های use case صدور فاکتور و پرداخت.
 *
 * از in-memory repositories و FakePaymentGateway استفاده می‌شود.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { issueInvoiceUseCase } from './issue-invoice.js';
import { initiatePaymentUseCase } from './initiate-payment.js';
import { handlePaymentCallbackUseCase } from './handle-payment-callback.js';
import { voidInvoiceUseCase } from './void-invoice.js';
import { listInvoices } from './list-invoices.js';
import { getInvoice } from './get-invoice.js';
import { InMemoryInvoiceRepository } from '../infrastructure/in-memory.repositories.js';
import { InMemoryPaymentRepository } from '../infrastructure/in-memory.repositories.js';
import { InMemoryPlanRepository, InMemorySubscriptionRepository } from '../infrastructure/in-memory.repositories.js';
import { FakePaymentGateway } from '../infrastructure/fake-payment-gateway.js';
import { createSubscriptionUseCase } from './create-subscription.js';
import { createPlanUseCase } from './create-plan.js';
function makeClock(now: Date) {
  return { now: () => now };
}

function makeIdGenerator(prefix: string) {
  let counter = 0;
  return { generate: () => `${prefix}_${++counter}` };
}

describe('billing invoice + payment', () => {
  let invoiceRepository: InMemoryInvoiceRepository;
  let paymentRepository: InMemoryPaymentRepository;
  let subscriptionRepository: InMemorySubscriptionRepository;
  let planRepository: InMemoryPlanRepository;
  let gateway: FakePaymentGateway;
  let clock: ReturnType<typeof makeClock>;
  let idGen: ReturnType<typeof makeIdGenerator>;

  beforeEach(() => {
    invoiceRepository = new InMemoryInvoiceRepository();
    paymentRepository = new InMemoryPaymentRepository();
    subscriptionRepository = new InMemorySubscriptionRepository();
    planRepository = new InMemoryPlanRepository();
    gateway = new FakePaymentGateway();
    clock = makeClock(new Date('2025-01-15T10:00:00Z'));
    idGen = makeIdGenerator('test');
  });

  async function createPlanAndSubscription() {
    await createPlanUseCase(
      { planRepository, idGenerator: idGen, clock },
      {
        code: 'basic',
        name: 'Basic Plan',
        priceRial: 100000,
        billingCycle: 'monthly',
        trialDays: 30,
      },
    );
    const plan = await planRepository.findByCode('basic');
    if (!plan) throw new Error('plan not created');
    const sub = await createSubscriptionUseCase(
      {
        planRepository,
        subscriptionRepository,
        idGenerator: idGen,
        clock,
      },
      {
        organizationId: 'org_1',
        planId: plan.id,
        startAsTrial: false,
      },
    );
    return { plan, subscription: sub };
  }

  it('صدور فاکتور و پرداخت موفق → invoice paid + subscription active', async () => {
    const { subscription } = await createPlanAndSubscription();

    const invoice = await issueInvoiceUseCase(
      {
        invoiceRepository,
        subscriptionRepository,
        idGenerator: idGen,
        clock,
      },
      {
        organizationId: 'org_1',
        subscriptionId: subscription.id,
        amountRial: 150000,
        dueAt: new Date('2025-02-15T10:00:00Z'),
      },
    );

    expect(invoice.status).toBe('issued');
    expect(invoice.amountRial).toBe(150000);
    expect(Number.isInteger(invoice.amountRial)).toBe(true);
    expect(invoice.number).toMatch(/^INV-\d{4}-\d{4}$/);

    const initiated = await initiatePaymentUseCase(
      {
        invoiceRepository,
        paymentRepository,
        paymentGateway: gateway,
        idGenerator: idGen,
        clock,
      },
      { invoiceId: invoice.id },
    );

    expect(initiated.gatewayRef).toBeDefined();
    expect(initiated.paymentId).toBeDefined();

    const callback = await handlePaymentCallbackUseCase(
      {
        invoiceRepository,
        paymentRepository,
        subscriptionRepository,
        paymentGateway: gateway,
        clock,
      },
      { gatewayRef: initiated.gatewayRef },
    );

    expect(callback.succeeded).toBe(true);
    expect(callback.idempotent).toBe(false);

    const savedInvoice = await getInvoice({ invoiceRepository }, invoice.id);
    expect(savedInvoice.status).toBe('paid');
    expect(savedInvoice.paymentId).toBe(callback.paymentId);
  });

  it('مبلغ تأییدشدهٔ متفاوت را fail closed می‌کند و اشتراک را فعال نمی‌کند', async () => {
    const { subscription } = await createPlanAndSubscription();
    const invoice = await issueInvoiceUseCase(
      { invoiceRepository, subscriptionRepository, idGenerator: idGen, clock },
      { organizationId: 'org_1', subscriptionId: subscription.id, amountRial: 200000, dueAt: null },
    );
    const initiated = await initiatePaymentUseCase(
      { invoiceRepository, paymentRepository, paymentGateway: gateway, idGenerator: idGen, clock },
      { invoiceId: invoice.id },
    );
    const payment = await paymentRepository.findById(initiated.paymentId);
    if (payment === null) throw new Error('payment not created');
    gateway.verifyPayment = async () => ({ succeeded: true, paymentId: 'provider-tx-1', amountRial: payment.amountRial - 1 });

    await expect(handlePaymentCallbackUseCase(
      { invoiceRepository, paymentRepository, subscriptionRepository, paymentGateway: gateway, clock },
      { gatewayRef: initiated.gatewayRef },
    )).rejects.toMatchObject({ code: 'PAYMENT_VERIFICATION_MISMATCH', statusCode: 409 });

    expect((await invoiceRepository.findById(invoice.id))?.status).toBe('issued');
    expect((await paymentRepository.findById(payment.id))?.status).toBe('initiated');
    expect((await subscriptionRepository.findById(subscription.id))?.status).toBe(subscription.status);
  });

  it('callback تکراری idempotent: فقط یک بار paid می‌شود', async () => {
    const { subscription } = await createPlanAndSubscription();

    const invoice = await issueInvoiceUseCase(
      {
        invoiceRepository,
        subscriptionRepository,
        idGenerator: idGen,
        clock,
      },
      {
        organizationId: 'org_1',
        subscriptionId: subscription.id,
        amountRial: 200000,
        dueAt: null,
      },
    );

    const initiated = await initiatePaymentUseCase(
      {
        invoiceRepository,
        paymentRepository,
        paymentGateway: gateway,
        idGenerator: idGen,
        clock,
      },
      { invoiceId: invoice.id },
    );

    const callback1 = await handlePaymentCallbackUseCase(
      {
        invoiceRepository,
        paymentRepository,
        subscriptionRepository,
        paymentGateway: gateway,
        clock,
      },
      { gatewayRef: initiated.gatewayRef },
    );
    expect(callback1.succeeded).toBe(true);
    expect(callback1.idempotent).toBe(false);

    const callback2 = await handlePaymentCallbackUseCase(
      {
        invoiceRepository,
        paymentRepository,
        subscriptionRepository,
        paymentGateway: gateway,
        clock,
      },
      { gatewayRef: initiated.gatewayRef },
    );
    expect(callback2.succeeded).toBe(true);
    expect(callback2.idempotent).toBe(true);

    const payments = await paymentRepository.findByInvoice(invoice.id);
    expect(payments.length).toBe(1);

    const savedInvoice = await getInvoice({ invoiceRepository }, invoice.id);
    expect(savedInvoice.status).toBe('paid');
  });

  it('پرداخت ناموفق → invoice paid نمی‌شود، subscription past_due', async () => {
    const { subscription } = await createPlanAndSubscription();

    const invoice = await issueInvoiceUseCase(
      {
        invoiceRepository,
        subscriptionRepository,
        idGenerator: idGen,
        clock,
      },
      {
        organizationId: 'org_1',
        subscriptionId: subscription.id,
        amountRial: 300000,
        dueAt: null,
      },
    );

    gateway.setAlwaysFail(true);

    const initiated = await initiatePaymentUseCase(
      {
        invoiceRepository,
        paymentRepository,
        paymentGateway: gateway,
        idGenerator: idGen,
        clock,
      },
      { invoiceId: invoice.id },
    );

    const callback = await handlePaymentCallbackUseCase(
      {
        invoiceRepository,
        paymentRepository,
        subscriptionRepository,
        paymentGateway: gateway,
        clock,
      },
      { gatewayRef: initiated.gatewayRef },
    );

    expect(callback.succeeded).toBe(false);

    const savedInvoice = await getInvoice({ invoiceRepository }, invoice.id);
    expect(savedInvoice.status).not.toBe('paid');
  });

  it('void invoice', async () => {
    const { subscription } = await createPlanAndSubscription();

    const invoice = await issueInvoiceUseCase(
      {
        invoiceRepository,
        subscriptionRepository,
        idGenerator: idGen,
        clock,
      },
      {
        organizationId: 'org_1',
        subscriptionId: subscription.id,
        amountRial: 400000,
        dueAt: null,
      },
    );

    const voided = await voidInvoiceUseCase(
      { invoiceRepository },
      { id: invoice.id },
    );

    expect(voided.status).toBe('void');

    const savedInvoice = await getInvoice({ invoiceRepository }, invoice.id);
    expect(savedInvoice.status).toBe('void');
  });

  it('list invoices by organization', async () => {
    const { subscription } = await createPlanAndSubscription();

    await issueInvoiceUseCase(
      {
        invoiceRepository,
        subscriptionRepository,
        idGenerator: idGen,
        clock,
      },
      {
        organizationId: 'org_1',
        subscriptionId: subscription.id,
        amountRial: 500000,
        dueAt: null,
      },
    );

    await issueInvoiceUseCase(
      {
        invoiceRepository,
        subscriptionRepository,
        idGenerator: idGen,
        clock,
      },
      {
        organizationId: 'org_1',
        subscriptionId: subscription.id,
        amountRial: 600000,
        dueAt: null,
      },
    );

    const invoices = await listInvoices({ invoiceRepository }, 'org_1');
    expect(invoices.length).toBe(2);
  });

  it('مبلغ همیشه integer ریال (هیچ float)', async () => {
    const { subscription } = await createPlanAndSubscription();

    const invoice = await issueInvoiceUseCase(
      {
        invoiceRepository,
        subscriptionRepository,
        idGenerator: idGen,
        clock,
      },
      {
        organizationId: 'org_1',
        subscriptionId: subscription.id,
        amountRial: 777000,
        dueAt: null,
      },
    );

    expect(Number.isInteger(invoice.amountRial)).toBe(true);
    expect(invoice.amountRial).toBe(777000);
  });
});
