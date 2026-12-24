/** تست واحد دامنهٔ سفارش مصرف‌کننده (بدون I/O). */

import { describe, expect, it } from 'vitest';
import { cancelOrder, confirmFulfilled, markPaid, placeOrder } from '../domain/order.js';
import { OrderError } from '../domain/errors.js';
import {
  createConsumerOrderPaymentIntentUseCase,
  payConsumerOrderUseCase,
  placeConsumerOrderUseCase,
  type ConsumerOrderDeps,
} from './orders.js';
import { InMemoryConsumerOrderRepository } from '../infrastructure/in-memory.consumer-order.repository.js';
import { InMemoryOutboxRepository } from '../../outbox/infrastructure/in-memory.repositories.js';
import type { PaymentGateway } from '../../billing/application/ports.js';

const base = {
  id: 'o1',
  organizationId: 'org1',
  consumerId: 'user1',
  number: 'CO-1',
  sellerOrgId: 'seller1',
  items: [
    { name: 'انگشتر طلا', unitPriceRial: '15000000', quantity: 2 },
    { name: 'زنجیر', unitPriceRial: '8000000', quantity: 1, skuId: 'sku-9' },
  ],
};

describe('consumer order domain', () => {
  it('places an order with bigint total and pending_payment status', () => {
    const order = placeOrder(base);
    expect(order.status).toBe('pending_payment');
    expect(order.totalRial).toBe('38000000');
    expect(order.items[0]?.lineTotalRial).toBe('30000000');
    expect(order.items[1]?.skuId).toBe('sku-9');
  });

  it('rejects empty items, zero total and bad quantity', () => {
    expect(() => placeOrder({ ...base, items: [] })).toThrowError(OrderError);
    expect(() => placeOrder({ ...base, items: [{ name: 'x', unitPriceRial: '0', quantity: 1 }] })).toThrowError(/مبلغ کل/);
    expect(() => placeOrder({ ...base, items: [{ name: 'x', unitPriceRial: '10', quantity: 0 }] })).toThrowError(/تعداد/);
    expect(() => placeOrder({ ...base, items: [{ name: 'x', unitPriceRial: '-5', quantity: 1 }] })).toThrowError(OrderError);
  });

  it('walks pending_payment → paid → fulfilled and guards transitions', () => {
    const placed = placeOrder(base);
    expect(() => confirmFulfilled(placed)).toThrowError(/پرداخت‌شده/);
    const paid = markPaid(placed, { method: 'gateway', paymentRef: 'REF-1' });
    expect(paid.status).toBe('paid');
    expect(paid.paymentRef).toBe('REF-1');
    expect(() => markPaid(paid, { method: 'gateway', paymentRef: 'REF-2' })).toThrowError(/قابل پرداخت/);
    expect(() => cancelOrder(paid)).toThrowError(/قابل لغو/);
    const fulfilled = confirmFulfilled(paid);
    expect(fulfilled.status).toBe('fulfilled');
    expect(fulfilled.fulfilledAt).not.toBeNull();
  });

  it('wallet fills default reference; gateway requires paymentRef', () => {
    const placed = placeOrder(base);
    expect(() => markPaid(placed, { method: 'gateway' })).toThrowError(/کد پیگیری/);
    expect(() => markPaid(placed, { method: 'crypto' })).toThrowError(/روش پرداخت/);
    const paid = markPaid(placed, { method: 'wallet' });
    expect(paid.paymentRef).toBe('wallet:user1');
  });

  it('cancels only pending_payment orders', () => {
    const placed = placeOrder(base);
    const cancelled = cancelOrder(placed, 'انصراف مشتری');
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.cancelReason).toBe('انصراف مشتری');
    expect(() => markPaid(cancelled, { method: 'wallet' })).toThrowError(/قابل پرداخت/);
  });
});


describe('consumer order provider-side payment verification', () => {
  const orderInput = {
    organizationId: 'org1', consumerId: 'user1', sellerOrgId: 'seller1', number: 'CO-VERIFY-1', items: base.items,
  };

  function buildGateway(overrides: Partial<PaymentGateway> = {}): PaymentGateway {
    return {
      createPaymentIntent: async () => ({ gatewayRef: 'ref-valid' }),
      verifyPayment: async () => ({ succeeded: true, paymentId: 'pay-1', amountRial: 38000000 }),
      refund: async () => undefined,
      ...overrides,
    };
  }

  async function setup(gateway: PaymentGateway) {
    const orders = new InMemoryConsumerOrderRepository();
    const outbox = new InMemoryOutboxRepository();
    let n = 0;
    const deps: ConsumerOrderDeps = {
      orders, outbox, paymentGateway: gateway,
      clock: { now: () => new Date('2026-01-01T00:00:00Z') },
      idGenerator: { generate: () => `id-${++n}` },
    };
    const order = await placeConsumerOrderUseCase(deps, orderInput);
    return { deps, orders, outbox, order };
  }

  it('rejects a provider verification whose amount differs from the order', async () => {
    const { deps, orders, outbox, order } = await setup(buildGateway({
      verifyPayment: async () => ({ succeeded: true, paymentId: 'pay-1', amountRial: 37999999 }),
    }));
    await expect(payConsumerOrderUseCase(deps, {
      organizationId: 'org1', consumerId: 'user1', orderId: order.id, method: 'gateway', paymentRef: 'ref-valid',
    })).rejects.toMatchObject({ code: 'PAYMENT_VERIFICATION_FAILED', status: 422 });
    expect((await orders.findById('org1', order.id))?.status).toBe('pending_payment');
    expect((await outbox.listPending()).items).toHaveLength(1); // فقط placed
  });

  it('rejects failed verification and accepts only a verified provider intent', async () => {
    const { deps, order } = await setup(buildGateway({
      verifyPayment: async (ref) => ref === 'ref-valid'
        ? { succeeded: true, paymentId: 'pay-1', amountRial: 38000000 }
        : { succeeded: false, paymentId: '', amountRial: 0 },
    }));
    await expect(payConsumerOrderUseCase(deps, {
      organizationId: 'org1', consumerId: 'user1', orderId: order.id, method: 'gateway', paymentRef: 'bad-ref',
    })).rejects.toMatchObject({ code: 'PAYMENT_VERIFICATION_FAILED' });
    const intent = await createConsumerOrderPaymentIntentUseCase(deps, {
      organizationId: 'org1', consumerId: 'user1', orderId: order.id,
    });
    expect(intent.gatewayRef).toBe('ref-valid');
    const paid = await payConsumerOrderUseCase(deps, {
      organizationId: 'org1', consumerId: 'user1', orderId: order.id, method: 'gateway', paymentRef: intent.gatewayRef,
    });
    expect(paid.order.status).toBe('paid');
  });

  it('does not accept unverified wallet payments through the order API', async () => {
    const { deps, order } = await setup(buildGateway());
    await expect(payConsumerOrderUseCase(deps, {
      organizationId: 'org1', consumerId: 'user1', orderId: order.id, method: 'wallet',
    })).rejects.toMatchObject({ code: 'PAYMENT_METHOD_UNAVAILABLE', status: 422 });
  });
});
