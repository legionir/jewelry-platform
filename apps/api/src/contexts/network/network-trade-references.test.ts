import { describe, expect, it } from 'vitest';
import {
  listTradeReferencesUseCase,
  recordTradeReferenceUseCase,
  transitionTradeReferenceUseCase,
} from './application/trade-references.js';
import { InMemoryTradeReferenceRepository } from './infrastructure/trade-reference.repository.js';

const deps = () => ({
  tradeReferenceRepository: new InMemoryTradeReferenceRepository(),
  idGenerator: { generate: () => crypto.randomUUID() },
  clock: { now: () => new Date() },
});

const base = {
  organizationId: 'org-seller',
  sellerOrganizationId: 'org-seller',
  buyerOrganizationId: 'org-buyer',
  sourceDocumentType: 'sales-order',
  sourceDocumentId: 'so-1',
  correlationId: 'corr-1',
};

describe('network trade references (DATA_MODEL section 5)', () => {
  it('records a pending reference with correlation id', async () => {
    const d = deps();
    const ref = await recordTradeReferenceUseCase(d, base);
    expect(ref.status).toBe('pending');
    expect(ref.correlationId).toBe('corr-1');
  });

  it('rejects self trade (seller equals buyer)', async () => {
    const d = deps();
    await expect(
      recordTradeReferenceUseCase(d, { ...base, buyerOrganizationId: 'org-seller' }),
    ).rejects.toThrow();
  });

  it('matches then closes, and rejects pending to closed', async () => {
    const d = deps();
    const ref = await recordTradeReferenceUseCase(d, base);
    const matched = await transitionTradeReferenceUseCase(d, {
      id: ref.id,
      organizationId: 'org-buyer',
      status: 'matched',
    });
    expect(matched.status).toBe('matched');
    const closed = await transitionTradeReferenceUseCase(d, {
      id: ref.id,
      organizationId: 'org-buyer',
      status: 'closed',
    });
    expect(closed.status).toBe('closed');
    const ref2 = await recordTradeReferenceUseCase(d, {
      ...base,
      sourceDocumentId: 'so-2',
      correlationId: 'corr-2',
    });
    await expect(
      transitionTradeReferenceUseCase(d, {
        id: ref2.id,
        organizationId: 'org-seller',
        status: 'closed',
      }),
    ).rejects.toThrow();
  });

  it('third party cannot see or transition the reference', async () => {
    const d = deps();
    const ref = await recordTradeReferenceUseCase(d, base);
    const list = await listTradeReferencesUseCase(d, { organizationId: 'org-stranger' });
    expect(list).toHaveLength(0);
    await expect(
      transitionTradeReferenceUseCase(d, {
        id: ref.id,
        organizationId: 'org-stranger',
        status: 'matched',
      }),
    ).rejects.toThrow();
  });
});
