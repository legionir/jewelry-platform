/**
 * Catalog context — آگهی عمومی انتشار (DATA_MODEL §6: catalog.public_listings).
 *
 * انتشار SKU در ویترین عمومی نیازمند consent مالک داده است؛ آگهی به snapshot
 * قیمت نمایشی و سیاست نمایش موجودی/تماس اشاره می‌کند (بدون افشای فیلد خصوصی).
 */

import { CatalogError } from './errors.js';

/** وضعیت نمایش آگهی. */
export const ListingVisibility = {
  Private: 'private',
  Unlisted: 'unlisted',
  Public: 'public',
} as const;

export type ListingVisibility = (typeof ListingVisibility)[keyof typeof ListingVisibility];

/** entity آگهی انتشار. */
export interface PublicListing {
  readonly id: string;
  readonly organizationId: string;
  readonly skuId: string;
  readonly visibility: ListingVisibility;
  readonly publishedAt: Date | null;
  readonly unpublishedAt: Date | null;
  readonly publicDescription: string | null;
  readonly displayPriceSnapshotId: string | null;
  readonly stockVisibility: string;
  readonly contactMode: string;
  readonly consentGivenBy: string | null;
  readonly consentGivenAt: Date | null;
}

/** آگهی یافت نشد. */
export class ListingNotFoundError extends CatalogError {
  constructor(id: string) {
    super('LISTING_NOT_FOUND', 'آگهی یافت نشد: ‎' + id, 404);
  }
}

/** خطای آگهی انتشار. */
export class ListingError extends CatalogError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'ListingError';
  }
}

/** ورودی ساخت آگهی (پیش‌نویس خصوصی). */
export interface CreateListingInput {
  id: string;
  organizationId: string;
  skuId: string;
  publicDescription?: string | null | undefined;
  displayPriceSnapshotId?: string | null | undefined;
  stockVisibility?: string | undefined;
  contactMode?: string | undefined;
}

/** ساخت آگهی خصوصی جدید (پیش‌فرض: مخفی). */
export function createListing(input: CreateListingInput): PublicListing {
  return {
    id: input.id,
    organizationId: input.organizationId,
    skuId: input.skuId,
    visibility: ListingVisibility.Private,
    publishedAt: null,
    unpublishedAt: null,
    publicDescription: input.publicDescription ?? null,
    displayPriceSnapshotId: input.displayPriceSnapshotId ?? null,
    stockVisibility: input.stockVisibility ?? 'hide',
    contactMode: input.contactMode ?? 'inquiry',
    consentGivenBy: null,
    consentGivenAt: null,
  };
}

/** انتشار آگهی (نیازمند consent صریح مالک داده). */
export function publishListing(
  listing: PublicListing,
  input: { visibility: ListingVisibility; consentGivenBy: string; consentGivenAt?: Date },
): PublicListing {
  if (input.visibility === ListingVisibility.Private) {
    throw new ListingError('INVALID_VISIBILITY', 'انتشار با visibility خصوصی بی‌معناست.', 400);
  }
  if (input.consentGivenBy.trim().length === 0) {
    throw new ListingError('CONSENT_REQUIRED', 'انتشار نیازمند consent مالک داده است.', 400);
  }
  return {
    ...listing,
    visibility: input.visibility,
    publishedAt: new Date(),
    unpublishedAt: null,
    consentGivenBy: input.consentGivenBy,
    consentGivenAt: input.consentGivenAt ?? new Date(),
  };
}

/** لغو انتشار آگهی. */
export function unpublishListing(listing: PublicListing): PublicListing {
  if (listing.visibility === ListingVisibility.Private && listing.publishedAt === null) {
    throw new ListingError('NOT_PUBLISHED', 'آگهی منتشر نشده است.', 409);
  }
  return { ...listing, visibility: ListingVisibility.Private, unpublishedAt: new Date() };
}
