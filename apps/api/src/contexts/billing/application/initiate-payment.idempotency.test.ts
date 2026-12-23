/**
 * Billing — idempotency شروع پرداخت: درخواست تکراری برای یک فاکتور نباید
 * پرداخت/Intent تازه در درگاه بسازد.
 */

import { describe, expect, it } from 'vitest';
import { initiatePaymentUseCase } from './initiate-payment.js';
import { issueInvoiceUseCase } from './issue-invoice.js';
import { handlePaymentCallbackUseCase } from './handle-payment-callback.js';
import {
  InMemoryInvoiceRepository,
  InMemoryPaymentRepository,
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
} from '../infrastructure/in-memory.repositories.js';
import { FakePaymentGateway } from '../infrastructure/fake-payment-gateway.js';
import { createPlanUseCase } from './create-plan.js';
import { createSubscriptionUseCase } from './create-subscription.js';

describe('initiatePaymentUseCase — idempotency', () => {
  it('reuses the pending initiated payment instead of creating a second gateway intent', async () => {
    const invoiceRepository = new InMemoryInvoiceRepository();
    const paymentRepository = new InMemoryPaymentRepository();
    const subscriptionRepository = new InMemorySubscriptionRepository();
    const planRepository = new InMemoryPlanRepository();
    const gateway = new FakePaymentGateway();
    const clock = { now: () => new Date('2025-03-01T10:00:00Z') };
    let n = 0;
    const idGenerator = { generate: () => `id_${++n}` };

    await createPlanUseCase(
      { planRepository, idGenerator, clock },
      { code: 'pro', name: 'Pro', priceRial: 100000, billingCycle: 'monthly', trialDays: 0 },
    );
    const plan = await planRepository.findByCode('pro');
    if (plan === null) throw new Error('plan not created');
    const subscription = await createSubscriptionUseCase(
      { planRepository, subscriptionRepository, idGenerator, clock },
      { organizationId: 'org_1', planId: plan.id },
    );
    const invoice = await issueInvoiceUseCase(
      { invoiceRepository, subscriptionRepository, idGenerator, clock },
      { organizationId: 'org_1', subscriptionId: subscription.id, amountRial: 100000, dueAt: null },
    );

    const deps = { invoiceRepository, paymentRepository, paymentGateway: gateway, idGenerator, clock };
    const first = await initiatePaymentUseCase(deps, { invoiceId: invoice.id });
    const second = await initiatePaymentUseCase(deps, { invoiceId: invoice.id });

    expect(first.idempotent).toBe(false);
    expect(second.idempotent).toBe(true);
    expect(second.paymentId).toBe(first.paymentId);
    expect(second.gatewayRef).toBe(first.gatewayRef);
    expect((await paymentRepository.findByInvoice(invoice.id)).length).toBe(1);

    // پس از پرداخت موفق، initiate دوباره رد می‌شود (فاکتور دیگر issued نیست)
    await handlePaymentCallbackUseCase(
      { invoiceRepository, paymentRepository, subscriptionRepository, paymentGateway: gateway, clock },
      { gatewayRef: first.gatewayRef },
    );
    await expect(initiatePaymentUseCase(deps, { invoiceId: invoice.id })).rejects.toThrow();
  });
});
