/**
 * Sales context — unit tests (domain + application).
 */
import { describe, expect, it } from 'vitest';
import { createSalesShipment, transitionShipmentStatus } from './domain/sales-shipment.js';
import { recordShipmentUseCase } from './application/record-shipment.js';
import { transitionShipmentUseCase } from './application/queries.js';
import { recordSalesReturnUseCase } from './application/record-sales-return.js';
import { InMemoryShipmentRepository, InMemoryReturnRepository } from './infrastructure/in-memory.repositories.js';

const now = new Date('2026-01-10T00:00:00.000Z');

function deps() {
  let n = 0;
  return {
    shipmentRepository: new InMemoryShipmentRepository(),
    returnRepository: new InMemoryReturnRepository(),
    clock: { now: () => now },
    idGenerator: { generate: () => `id-${++n}` },
  };
}

describe('sales shipment', () => {
  it('creates shipment with price snapshot', () => {
    const s = createSalesShipment({
      id: 's1',
      organizationId: 'org-seller',
      buyerOrganizationId: 'org-buyer',
      salesOrderId: 'so-1',
      sourcePurchaseOrderId: 'po-1',
      code: 'SH-001',
      lines: [{ lineId: 'l1', skuId: 'sku-1', orderedQuantity: '20', shippedQuantity: '12', unitPriceRial: '100' }],
      now,
    });
    expect(s.totalRial).toBe('1200');
    expect(s.status).toBe('draft');
  });

  it('records partial shipment and return with cap', async () => {
    const d = deps();
    const ship = await recordShipmentUseCase(d, {
      organizationId: 'org-seller',
      buyerOrganizationId: 'org-buyer',
      salesOrderId: 'so-1',
      sourcePurchaseOrderId: 'po-1',
      code: 'SH-002',
      lines: [{ lineId: 'l1', skuId: 'sku-1', orderedQuantity: '20', shippedQuantity: '12', unitPriceRial: '100' }],
    });
    expect(ship.totalRial).toBe('1200');
    await transitionShipmentUseCase(d, { organizationId: 'org-seller', shipmentId: ship.id, to: 'shipped' });
    const ret = await recordSalesReturnUseCase(d, {
      organizationId: 'org-seller',
      shipmentId: ship.id,
      code: 'SR-001',
      lines: [{ lineId: 'l1', quantity: '2' }],
      reason: 'مغایرت وزنی',
    });
    expect(ret.totalRial).toBe('200');
  });

  it('rejects duplicate code in same org', async () => {
    const d = deps();
    const base = {
      organizationId: 'org-seller',
      buyerOrganizationId: 'org-buyer',
      salesOrderId: 'so-1',
      sourcePurchaseOrderId: 'po-1',
      code: 'SH-DUP',
      lines: [{ lineId: 'l1', skuId: 'sku-1', orderedQuantity: '5', shippedQuantity: '5', unitPriceRial: '10' }],
    };
    await recordShipmentUseCase(d, base);
    await expect(recordShipmentUseCase(d, base)).rejects.toThrow();
  });

  it('transitions draft->shipped->delivered and requires reason for dispute', () => {
    const s = createSalesShipment({
      id: 's9',
      organizationId: 'o1',
      buyerOrganizationId: 'o2',
      salesOrderId: 'so-9',
      sourcePurchaseOrderId: 'po-9',
      code: 'SH-009',
      lines: [{ lineId: 'l1', skuId: 'sku-1', orderedQuantity: '10', shippedQuantity: '10', unitPriceRial: '50' }],
      now,
    });
    const shipped = transitionShipmentStatus(s, 'shipped', { changedAt: now });
    expect(shipped.status).toBe('shipped');
    expect(() => transitionShipmentStatus(shipped, 'disputed', { changedAt: now, reason: '' })).toThrow();
    const disputed = transitionShipmentStatus(shipped, 'disputed', { changedAt: now, reason: 'اختلاف' });
    expect(disputed.status).toBe('disputed');
  });
});
