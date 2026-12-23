/** تست واحد دامنهٔ سفارش مصرف‌کننده (بدون I/O). */

import { describe, expect, it } from 'vitest';
import { cancelOrder, confirmFulfilled, markPaid, placeOrder } from '../domain/order.js';
import { OrderError } from '../domain/errors.js';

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
