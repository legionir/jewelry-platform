/**
 * Catalog context — use caseهای آگهی عمومی انتشار.
 */

import {
  createListing,
  publishListing,
  unpublishListing,
  ListingVisibility,
  type ListingVisibility as ListingVisibilityType,
  type PublicListing,
} from '../domain/public-listing.js';
import { SkuNotFoundError } from '../domain/errors.js';
import { ListingNotFoundError } from '../domain/public-listing.js';
import type { SkuRepository } from './ports.js';

/** پورت ذخیره آگهی‌ها. */
export interface PublicListingRepository {
  create(listing: PublicListing): Promise<PublicListing>;
  findById(id: string): Promise<PublicListing | null>;
  findBySku(organizationId: string, skuId: string): Promise<PublicListing | null>;
  listByOrganization(organizationId: string): Promise<PublicListing[]>;
  update(listing: PublicListing): Promise<PublicListing>;
}

/** وابستگی‌های مشترک. */
export interface ListingDeps {
  listingRepository: PublicListingRepository;
  skuRepository: SkuRepository;
  idGenerator: { generate(): string };
}

async function requireSku(deps: ListingDeps, organizationId: string, skuId: string): Promise<void> {
  const sku = await deps.skuRepository.findById(organizationId, skuId);
  if (sku === null) throw new SkuNotFoundError(skuId);
}

/** ساخت آگهی خصوصی برای SKU. */
export async function createListingUseCase(
  deps: ListingDeps,
  input: {
    organizationId: string;
    skuId: string;
    publicDescription?: string | null | undefined;
    displayPriceSnapshotId?: string | null | undefined;
  },
): Promise<PublicListing> {
  await requireSku(deps, input.organizationId, input.skuId);
  const existing = await deps.listingRepository.findBySku(input.organizationId, input.skuId);
  if (existing !== null) return existing;
  return deps.listingRepository.create(
    createListing({
      id: deps.idGenerator.generate(),
      organizationId: input.organizationId,
      skuId: input.skuId,
      publicDescription: input.publicDescription,
      displayPriceSnapshotId: input.displayPriceSnapshotId,
    }),
  );
}

/** انتشار آگهی با consent مالک داده. */
export async function publishListingUseCase(
  deps: ListingDeps,
  input: { organizationId: string; listingId: string; visibility: ListingVisibilityType; consentGivenBy: string },
): Promise<PublicListing> {
  const existing = await deps.listingRepository.findById(input.listingId);
  if (existing === null || existing.organizationId !== input.organizationId) {
    throw new ListingNotFoundError(input.listingId);
  }
  return deps.listingRepository.update(
    publishListing(existing, { visibility: input.visibility, consentGivenBy: input.consentGivenBy }),
  );
}

/** لغو انتشار آگهی. */
export async function unpublishListingUseCase(
  deps: ListingDeps,
  input: { organizationId: string; listingId: string },
): Promise<PublicListing> {
  const existing = await deps.listingRepository.findById(input.listingId);
  if (existing === null || existing.organizationId !== input.organizationId) {
    throw new ListingNotFoundError(input.listingId);
  }
  return deps.listingRepository.update(unpublishListing(existing));
}

/** فهرست آگهی‌های سازمان. */
export async function listListingsUseCase(
  deps: ListingDeps,
  input: { organizationId: string },
): Promise<PublicListing[]> {
  return deps.listingRepository.listByOrganization(input.organizationId);
}

export { ListingVisibility };
