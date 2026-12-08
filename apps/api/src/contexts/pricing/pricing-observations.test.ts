import { describe, expect, it } from 'vitest';
import {
  approveRateObservationUseCase,
  latestValidObservationUseCase,
  recordRateObservationUseCase,
  rejectRateObservationUseCase,
} from './application/observations.js';
import { InMemoryRateObservationRepository } from './infrastructure/observation.repository.js';

const deps = () => ({
  observationRepository: new InMemoryRateObservationRepository(),
  idGenerator: { generate: () => crypto.randomUUID() },
});

describe('pricing rate observations (DATA_MODEL section 7)', () => {
  it('register observation as pending with numeric price', async () => {
    const d = deps();
    const o = await recordRateObservationUseCase(d, {
      organizationId: 'org-1', metalCode: 'XAU', finenessBasis: 750, pricePerGramRial: '8250000.5', sourceCode: 'manual-board',
    });
    expect(o.status).toBe('pending');
    expect(o.pricePerGramRial).toBe('8250000.5');
  });

  it('float fineness basis is rejected', async () => {
    const d = deps();
    await expect(
      recordRateObservationUseCase(d, {
        organizationId: 'org-1', metalCode: 'XAU', finenessBasis: 749.5, pricePerGramRial: '1', sourceCode: 'x',
      }),
    ).rejects.toThrow();
  });

  it('approve then latest-valid resolves it', async () => {
    const d = deps();
    const o = await recordRateObservationUseCase(d, {
      organizationId: 'org-1', metalCode: 'XAU', finenessBasis: 1000, pricePerGramRial: '9000000', sourceCode: 'board',
    });
    await approveRateObservationUseCase(d, { id: o.id, approvedBy: 'manager-1' });
    const latest = await latestValidObservationUseCase(d, { organizationId: 'org-1', metalCode: 'XAU', at: new Date() });
    expect(latest?.id).toBe(o.id);
  });

  it('double approve is rejected', async () => {
    const d = deps();
    const o = await recordRateObservationUseCase(d, {
      organizationId: null, metalCode: 'XAU', finenessBasis: 1000, pricePerGramRial: '9000000', sourceCode: 'platform-feed',
    });
    await approveRateObservationUseCase(d, { id: o.id, approvedBy: 'platform-admin' });
    await expect(approveRateObservationUseCase(d, { id: o.id, approvedBy: 'x' })).rejects.toThrow();
    const rejected = await recordRateObservationUseCase(d, {
      organizationId: null, metalCode: 'XAU', finenessBasis: 1000, pricePerGramRial: '1', sourceCode: 'bad',
    });
    await rejectRateObservationUseCase(d, { id: rejected.id });
    const latest = await latestValidObservationUseCase(d, { organizationId: 'org-9', metalCode: 'XAU', at: new Date() });
    expect(latest?.id).toBe(o.id);
  });
});
