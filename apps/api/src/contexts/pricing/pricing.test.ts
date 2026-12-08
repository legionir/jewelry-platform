/** Pricing unit + routes tests. */
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { addPricingRuleUseCase, createPriceListUseCase, snapshotPriceUseCase } from './application/pricing.js';
import { registerPricingRoutes } from './presentation/pricing.routes.js';
import { InMemoryPriceListRepository, InMemoryRuleRepository, InMemorySnapshotRepository } from './infrastructure/in-memory.repositories.js';

function deps() {
  let n = 0;
  return {
    priceLists: new InMemoryPriceListRepository(),
    rules: new InMemoryRuleRepository(),
    snapshots: new InMemorySnapshotRepository(),
    clock: { now: () => new Date('2026-02-01T00:00:00.000Z') },
    idGenerator: { generate: () => `p-${++n}` },
  };
}

describe('pricing', () => {
  it('creates list + versioned rules + snapshot (old snapshot immutable)', async () => {
    const d = deps();
    const list = await createPriceListUseCase(d, { organizationId: 'o1', code: 'PL-1', name: 'عمومی' });
    const r1 = await addPricingRuleUseCase(d, {
      organizationId: 'o1', priceListId: list.id, skuId: 'sku-1',
      unitPriceRial: '100', effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    });
    expect(r1.ruleVersion).toBe(1);
    const r2 = await addPricingRuleUseCase(d, {
      organizationId: 'o1', priceListId: list.id, skuId: 'sku-1',
      unitPriceRial: '120', effectiveFrom: new Date('2026-02-01T00:00:00.000Z'),
    });
    expect(r2.ruleVersion).toBe(2);
    const sOld = await snapshotPriceUseCase(d, {
      organizationId: 'o1', priceListId: list.id, skuId: 'sku-1',
      at: new Date('2026-01-15T00:00:00.000Z'),
    });
    expect(sOld.unitPriceRial).toBe('100');
    const sNew = await snapshotPriceUseCase(d, {
      organizationId: 'o1', priceListId: list.id, skuId: 'sku-1',
      at: new Date('2026-02-15T00:00:00.000Z'),
    });
    expect(sNew.unitPriceRial).toBe('120');
  });

  it('routes: create list + rule + snapshot', async () => {
    const app = Fastify();
    let n = 0;
    registerPricingRoutes(app, {
      priceLists: new InMemoryPriceListRepository(),
      rules: new InMemoryRuleRepository(),
      snapshots: new InMemorySnapshotRepository(),
      clock: { now: () => new Date('2026-02-10T00:00:00.000Z') },
      idGenerator: { generate: () => `t-${++n}` },
    });
    const h = { 'x-organization-id': 'o1' };
    const c = await app.inject({ method: 'POST', url: '/pricing/lists', headers: h, payload: { code: 'PL-A', name: 'A' } });
    expect(c.statusCode).toBe(201);
    const id = c.json().data.id;
    const r = await app.inject({
      method: 'POST', url: `/pricing/lists/${id}/rules`, headers: h,
      payload: { skuId: 'sku-9', unitPriceRial: '55', effectiveFrom: '2026-01-01T00:00:00.000Z' },
    });
    expect(r.statusCode).toBe(201);
    const s = await app.inject({ method: 'GET', url: `/pricing/snapshot?priceListId=${id}&skuId=sku-9`, headers: h });
    expect(s.json().data.unitPriceRial).toBe('55');
  });
});
