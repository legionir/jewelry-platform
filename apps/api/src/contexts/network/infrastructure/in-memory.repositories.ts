/**
 * Network context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL) استفاده می‌شود و دقیقاً همان قرارداد
 * پورت‌های application را پیاده می‌کند.
 *
 * tenant isolation: findVisibleById و listForOrganization هرگز رکوردی خارج
 * از سازمان جاری برنمی‌گردانند.
 */

import type { BusinessRelationship } from '../domain/relationship.js';
import type { DataShareConsent } from '../domain/consent.js';
import type { ConsentRepository, RelationshipRepository } from '../application/ports.js';

/** repository روابط تجاری در حافظه. */
export class InMemoryRelationshipRepository implements RelationshipRepository {
  private readonly relationships = new Map<string, BusinessRelationship>();

  async findById(id: string): Promise<BusinessRelationship | null> {
    return this.relationships.get(id) ?? null;
  }

  async findVisibleById(
    id: string,
    organizationId: string,
  ): Promise<BusinessRelationship | null> {
    const relationship = this.relationships.get(id);
    if (relationship === undefined) return null;
    const isParty =
      relationship.fromOrganizationId === organizationId ||
      relationship.toOrganizationId === organizationId;
    return isParty ? relationship : null;
  }

  async listForOrganization(organizationId: string): Promise<BusinessRelationship[]> {
    return [...this.relationships.values()]
      .filter(
        (relationship) =>
          relationship.fromOrganizationId === organizationId ||
          relationship.toOrganizationId === organizationId,
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async existsBetween(fromOrganizationId: string, toOrganizationId: string): Promise<boolean> {
    for (const relationship of this.relationships.values()) {
      const direct =
        relationship.fromOrganizationId === fromOrganizationId &&
        relationship.toOrganizationId === toOrganizationId;
      const reverse =
        relationship.fromOrganizationId === toOrganizationId &&
        relationship.toOrganizationId === fromOrganizationId;
      if (direct || reverse) return true;
    }
    return false;
  }

  async create(relationship: BusinessRelationship): Promise<BusinessRelationship> {
    this.relationships.set(relationship.id, relationship);
    return relationship;
  }

  async update(relationship: BusinessRelationship): Promise<BusinessRelationship> {
    this.relationships.set(relationship.id, relationship);
    return relationship;
  }

  /** فقط تست: دسترسی مستقیم. */
  get(id: string): BusinessRelationship | undefined {
    return this.relationships.get(id);
  }
}

/** repository موافقت‌های اشتراک داده در حافظه. */
export class InMemoryConsentRepository implements ConsentRepository {
  private readonly consents = new Map<string, DataShareConsent>();

  async findById(id: string): Promise<DataShareConsent | null> {
    return this.consents.get(id) ?? null;
  }

  async listByRelationship(relationshipId: string): Promise<DataShareConsent[]> {
    return [...this.consents.values()]
      .filter((consent) => consent.relationshipId === relationshipId)
      .sort((a, b) => a.grantedAt.getTime() - b.grantedAt.getTime());
  }

  async listForOwner(ownerOrganizationId: string): Promise<DataShareConsent[]> {
    return [...this.consents.values()]
      .filter((consent) => consent.ownerOrganizationId === ownerOrganizationId)
      .sort((a, b) => a.grantedAt.getTime() - b.grantedAt.getTime());
  }

  async create(consent: DataShareConsent): Promise<DataShareConsent> {
    this.consents.set(consent.id, consent);
    return consent;
  }

  async update(consent: DataShareConsent): Promise<DataShareConsent> {
    this.consents.set(consent.id, consent);
    return consent;
  }

  /** فقط تست: دسترسی مستقیم. */
  get(id: string): DataShareConsent | undefined {
    return this.consents.get(id);
  }
}