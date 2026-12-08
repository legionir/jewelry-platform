/**
 * Sales routes — API tests via fastify.inject.
 */
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerSalesRoutes } from './presentation/sales.routes.js';
import { InMemoryShipmentRepository, InMemoryReturnRepository } from './infrastructure/in-memory.repositories.js';

function build() {
  const app = Fastify();
  registerSalesRoutes(app, {
    shipmentRepository: new InMemoryShipmentRepository(),
    returnRepository: new InMemoryReturnRepository(),
    clock: { now: () => new Date('2026-01-10T00:00:00.000Z') },
    idGenerator: (() => { let n = 0; return { generate: () => `t-${++n}` }; })(),
  });
  return app;
}

const headers = { 'x-organization-id': 'org-seller' };

describe('sales routes', () => {
  it('full flow: shipment -> transition -> return', async () => {
    const app = build();
    const create = await app.inject({
      method: 'POST',
      url: '/sales/shipments',
      headers,
      payload: {
        buyerOrganizationId: 'org-buyer',
        salesOrderId: 'so-1',
        sourcePurchaseOrderId: 'po-1',
        code: 'SH-API-1',
        lines: [{ lineId: 'l1', skuId: 'sku-1', orderedQuantity: '20', shippedQuantity: '12', unitPriceRial: '100' }],
      },
    });
    expect(create.statusCode).toBe(201);
    const ship = create.json().data;
    expect(ship.totalRial).toBe('1200');

    const tr = await app.inject({
      method: 'POST',
      url: `/sales/shipments/${ship.id}/transition`,
      headers,
      payload: { to: 'shipped' },
    });
    expect(tr.statusCode).toBe(200);

    const ret = await app.inject({
      method: 'POST',
      url: `/sales/shipments/${ship.id}/returns`,
      headers,
      payload: { code: 'SR-API-1', lines: [{ lineId: 'l1', quantity: '2' }], reason: 'مرجوعی جزئی' },
    });
    expect(ret.statusCode).toBe(201);

    const list = await app.inject({ method: 'GET', url: '/sales/shipments', headers });
    expect(list.json().total).toBe(1);
  });

  it('tenant isolation: other org sees nothing', async () => {
    const app = build();
    await app.inject({
      method: 'POST',
      url: '/sales/shipments',
      headers,
      payload: {
        buyerOrganizationId: 'org-buyer',
        salesOrderId: 'so-2',
        sourcePurchaseOrderId: 'po-2',
        code: 'SH-ISO',
        lines: [{ lineId: 'l1', skuId: 'sku-1', orderedQuantity: '5', shippedQuantity: '5', unitPriceRial: '10' }],
      },
    });
    const other = await app.inject({
      method: 'GET',
      url: '/sales/shipments',
      headers: { 'x-organization-id': 'org-other' },
    });
    expect(other.json().total).toBe(0);
  });
});
