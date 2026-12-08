/**
 * Catalog context — پیاده‌سازی in-memory شناسه انطباق و آگهی‌ها.
 */

import type { ProductComplianceData } from '../domain/product-compliance.js';
import type { PublicListing } from '../domain/public-listing.js';
import type { ComplianceDataRepository } from '../application/compliance.js';
import type { PublicListingRepository } from '../application/listings.js';

/** مخزن in-memory شناسه‌های انطباق (کلید: org + sku). */
export class InMemoryComplianceDataRepository implements ComplianceDataRepository {
  private readonly store = new Map<string, ProductComplianceData>();

  private key(organizationId: string, skuId: string): string {
    return organizationId + '|' + skuId;
  }

  async upsert(record: ProductComplianceData): Promise<ProductComplianceData> {
    this.store.set(this.key(record.organizationId, record.skuId), record);
    return record;
  }

  async findBySku(organizationId: string, skuId: string): Promise<ProductComplianceData | null> {
    return this.store.get(this.key(organizationId, skuId)) ?? null;
  }

  async update(record: ProductComplianceData): Promise<ProductComplianceData> {
    this.store.set(this.key(record.organizationId, record.skuId), record);
    return record;
  }
}

/** مخزن in-memory آگهی‌های انتشار. */
export class InMemoryPublicListingRepository implements PublicListingRepository {
  private readonly store = new Map<string, PublicListing>();

  async create(listing: PublicListing): Promise<PublicListing> {
    this.store.set(listing.id, listing);
    return listing;
  }

  async findById(id: string): Promise<PublicListing | null> {
    return this.store.get(id) ?? null;
  }

  async findBySku(organizationId: string, skuId: string): Promise<PublicListing | null> {
    for (const l of this.store.values()) {
      if (l.organizationId === organizationId && l.skuId === skuId) return l;
    }
    return null;
  }

  async listByOrganization(organizationId: string): Promise<PublicListing[]> {
    return [...this.store.values()].filter((l) => l.organizationId === organizationId);
  }

  async update(listing: PublicListing): Promise<PublicListing> {
    this.store.set(listing.id, listing);
    return listing;
  }
}
