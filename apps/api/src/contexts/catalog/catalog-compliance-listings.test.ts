import { describe, expect, it } from 'vitest';
import { upsertComplianceDataUseCase, verifyComplianceDataUseCase } from './application/compliance.js';
import { createListingUseCase, publishListingUseCase, unpublishListingUseCase } from './application/listings.js';
import { InMemoryComplianceDataRepository, InMemoryPublicListingRepository } from './infrastructure/compliance-listing.repository.js';
import { ListingVisibility } from './domain/public-listing.js';
import type { SkuRepository } from './application/ports.js';

const skuRepository = {
  findById: async () => ({ id: 'sku-1' }),
  create: async (s: unknown) => s,
  findBySkuCode: async () => null,
  listByOrganization: async () => [],
  listAll: async () => [],
} as unknown as SkuRepository;
const idGenerator = { generate: () => crypto.randomUUID() };

describe('catalog compliance + listings (DATA_MODEL section 6)', () => {
  it('register and verify product compliance', async () => {
    const deps = { complianceRepository: new InMemoryComplianceDataRepository(), skuRepository, idGenerator };
    const rec = await upsertComplianceDataUseCase(deps, {
      organizationId: 'org-1', skuId: 'sku-1', manufacturerCode: 'M-100', standardMark: 'ISIRI-2132',
    });
    expect(rec.status).toBe('draft');
    const verified = await verifyComplianceDataUseCase(deps, {
      organizationId: 'org-1', skuId: 'sku-1', verifiedSource: 'national-standard-org',
    });
    expect(verified.status).toBe('verified');
  });

  it('publish without consent is rejected', async () => {
    const deps = { listingRepository: new InMemoryPublicListingRepository(), skuRepository, idGenerator };
    const draft = await createListingUseCase(deps, { organizationId: 'org-1', skuId: 'sku-1' });
    await expect(
      publishListingUseCase(deps, { organizationId: 'org-1', listingId: draft.id, visibility: ListingVisibility.Public, consentGivenBy: '  ' }),
    ).rejects.toThrow();
  });

  it('publish and unpublish cycle', async () => {
    const deps = { listingRepository: new InMemoryPublicListingRepository(), skuRepository, idGenerator };
    const draft2 = await createListingUseCase(deps, { organizationId: 'org-1', skuId: 'sku-1' });
    const pub = await publishListingUseCase(deps, {
      organizationId: 'org-1', listingId: draft2.id, visibility: ListingVisibility.Public, consentGivenBy: 'owner-1',
    });
    expect(pub.visibility).toBe('public');
    expect(pub.consentGivenBy).toBe('owner-1');
    const unpub = await unpublishListingUseCase(deps, { organizationId: 'org-1', listingId: draft2.id });
    expect(unpub.visibility).toBe('private');
  });
});
