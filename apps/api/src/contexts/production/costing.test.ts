import { describe, expect, it } from 'vitest';
import { createProductionCostSnapshot } from './domain/costing.js';

const base = {
  id: 'cost-1', organizationId: 'org-1', productionOrderId: 'po-1',
  method: 'weighted_average' as const, actorId: 'actor-1', createdAt: new Date('2026-12-24T00:00:00Z'),
};
const line = (category: 'metal' | 'labor' = 'metal') => ({
  category, description: 'gold', quantity: '2.5', unit: 'g', unitRateRial: '1000000',
  rateSource: 'gold-board:2026-12-24', rateCapturedAt: new Date('2026-12-24T00:00:00Z'),
});

describe('production costing domain', () => {
  it('calculates exact rial amounts and category totals without float arithmetic', () => {
    const snapshot = createProductionCostSnapshot({ ...base, lines: [line(), line('labor')] });
    expect(snapshot.lines.map((item) => item.amountRial)).toEqual(['2500000', '2500000']);
    expect(snapshot.totalsRial).toEqual({ metal: '2500000', labor: '2500000', stone: '0', overhead: '0', external: '0' });
    expect(snapshot.totalRial).toBe('5000000');
  });

  it('requires a source lot for identified metal/stone and rejects invalid inputs', () => {
    expect(() => createProductionCostSnapshot({
      ...base, method: 'specific_identification', lines: [line()],
    })).toThrowError(expect.objectContaining({ code: 'COSTING_LOT_REQUIRED' }));
    expect(() => createProductionCostSnapshot({ ...base, lines: [{ ...line(), unitRateRial: '0' }] }))
      .toThrowError(expect.objectContaining({ code: 'INVALID_COST_RATE' }));
  });
});
