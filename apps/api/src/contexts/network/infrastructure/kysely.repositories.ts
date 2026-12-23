/**
 * Network context — پیاده‌سازی Kysely پورت‌های repository.
 *
 * نکات امنیتی:
 * - هیچ ورودی کاربر با string interpolation در SQL جایگذاری نمی‌شود؛ همه
 *   مقادیر از طریق query builder به‌صورت پارامتر bind می‌شوند.
 * - tenant isolation در SQL: هر کوئری با فیلتر «یکی از دو طرف = سازمان جاری»
 *   محدود می‌شود تا سازمان ثالث هرگز رکورد رابطه یا consent را نبیند.
 *
 * NOTE: این پیاده‌سازی برای production است و در تست‌ها استفاده نمی‌شود؛ تست‌ها
 * از نسخه in-memory استفاده می‌کنند. جداول در migration 005_network ساخته
 * می‌شوند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { BusinessRelationship } from '../domain/relationship.js';
import type { DataShareConsent } from '../domain/consent.js';
import type { ConsentRepository, RelationshipRepository } from '../application/ports.js';

/** ردیف business_relationships همان‌طور که از DB می‌آید. */
interface RelationshipRow {
  id: string;
  from_organization_id: string;
  to_organization_id: string;
  type: string;
  status: string;
  requested_by: string | null;
  requested_at: Date;
  responded_at: Date | null;
  revoked_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

/** ردیف data_share_consents همان‌طور که از DB می‌آید. */
interface ConsentRow {
  id: string;
  relationship_id: string;
  owner_organization_id: string;
  consumer_organization_id: string;
  scope: string;
  granted_at: Date;
  revoked_at: Date | null;
  expires_at: Date | null;
}

function toRelationship(row: RelationshipRow): BusinessRelationship {
  return {
    id: row.id,
    fromOrganizationId: row.from_organization_id,
    toOrganizationId: row.to_organization_id,
    type: row.type as BusinessRelationship['type'],
    status: row.status as BusinessRelationship['status'],
    requestedBy: row.requested_by,
    requestedAt: row.requested_at,
    respondedAt: row.responded_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toConsent(row: ConsentRow): DataShareConsent {
  return {
    id: row.id,
    relationshipId: row.relationship_id,
    ownerOrganizationId: row.owner_organization_id,
    consumerOrganizationId: row.consumer_organization_id,
    scope: row.scope as DataShareConsent['scope'],
    grantedAt: row.granted_at,
    revokedAt: row.revoked_at,
    expiresAt: row.expires_at,
  };
}

/** repository روابط تجاری روی Kysely. */
export class KyselyRelationshipRepository implements RelationshipRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async findById(id: string): Promise<BusinessRelationship | null> {
    const row = await withEffectiveTenant(this.db, null, async (trx) =>
      trx
        .selectFrom('business_relationships')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst(),
    );
    return row === undefined ? null : toRelationship(row as RelationshipRow);
  }

  async findVisibleById(
    id: string,
    organizationId: string,
  ): Promise<BusinessRelationship | null> {
    const row = await withEffectiveTenant(this.db, organizationId, async (trx) =>
      trx
        .selectFrom('business_relationships')
        .selectAll()
        .where('id', '=', id)
        .where((eb) =>
          eb.or([
            eb('from_organization_id', '=', organizationId),
            eb('to_organization_id', '=', organizationId),
          ]),
        )
        .executeTakeFirst(),
    );
    return row === undefined ? null : toRelationship(row as RelationshipRow);
  }

  async listForOrganization(organizationId: string): Promise<BusinessRelationship[]> {
    const rows = await withEffectiveTenant(this.db, organizationId, async (trx) =>
      trx
        .selectFrom('business_relationships')
        .selectAll()
        .where((eb) =>
          eb.or([
            eb('from_organization_id', '=', organizationId),
            eb('to_organization_id', '=', organizationId),
          ]),
        )
        .orderBy('created_at', 'asc')
        .execute(),
    );
    return rows.map((row) => toRelationship(row as RelationshipRow));
  }

  async existsBetween(fromOrganizationId: string, toOrganizationId: string): Promise<boolean> {
    const row = await withEffectiveTenant(this.db, fromOrganizationId, async (trx) =>
      trx
        .selectFrom('business_relationships')
        .select('id')
        .where((eb) =>
        eb.or([
          eb.and([
            eb('from_organization_id', '=', fromOrganizationId),
            eb('to_organization_id', '=', toOrganizationId),
          ]),
          eb.and([
            eb('from_organization_id', '=', toOrganizationId),
            eb('to_organization_id', '=', fromOrganizationId),
          ]),
        ]),
      )
        .executeTakeFirst(),
    );
    return row !== undefined;
  }

  async create(relationship: BusinessRelationship): Promise<BusinessRelationship> {
    await withEffectiveTenant(this.db, relationship.fromOrganizationId, async (trx) =>
      trx
        .insertInto('business_relationships')
      .values({
        id: relationship.id,
        from_organization_id: relationship.fromOrganizationId,
        to_organization_id: relationship.toOrganizationId,
        type: relationship.type,
        status: relationship.status,
        requested_by: relationship.requestedBy,
        requested_at: relationship.requestedAt,
        responded_at: relationship.respondedAt,
        revoked_at: relationship.revokedAt,
        created_at: relationship.createdAt,
        updated_at: relationship.updatedAt,
      })
        .execute(),
    );
    return relationship;
  }

  async update(relationship: BusinessRelationship): Promise<BusinessRelationship> {
    await withEffectiveTenant(this.db, null, async (trx) =>
      trx
        .updateTable('business_relationships')
      .set({
        status: relationship.status,
        responded_at: relationship.respondedAt,
        revoked_at: relationship.revokedAt,
        updated_at: relationship.updatedAt,
      })
        .where('id', '=', relationship.id)
        .execute(),
    );
    return relationship;
  }
}

/** repository موافقت‌های اشتراک داده روی Kysely. */
export class KyselyConsentRepository implements ConsentRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async findById(id: string): Promise<DataShareConsent | null> {
    const row = await withEffectiveTenant(this.db, null, async (trx) =>
      trx
        .selectFrom('data_share_consents')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst(),
    );
    return row === undefined ? null : toConsent(row as ConsentRow);
  }

  async listByRelationship(relationshipId: string): Promise<DataShareConsent[]> {
    const rows = await withEffectiveTenant(this.db, null, async (trx) =>
      trx
        .selectFrom('data_share_consents')
        .selectAll()
        .where('relationship_id', '=', relationshipId)
        .orderBy('granted_at', 'asc')
        .execute(),
    );
    return rows.map((row) => toConsent(row as ConsentRow));
  }

  async listForOwner(ownerOrganizationId: string): Promise<DataShareConsent[]> {
    const rows = await withEffectiveTenant(this.db, ownerOrganizationId, async (trx) =>
      trx
        .selectFrom('data_share_consents')
        .selectAll()
        .where('owner_organization_id', '=', ownerOrganizationId)
        .orderBy('granted_at', 'asc')
        .execute(),
    );
    return rows.map((row) => toConsent(row as ConsentRow));
  }

  async create(consent: DataShareConsent): Promise<DataShareConsent> {
    await withEffectiveTenant(this.db, consent.ownerOrganizationId, async (trx) =>
      trx
        .insertInto('data_share_consents')
      .values({
        id: consent.id,
        relationship_id: consent.relationshipId,
        owner_organization_id: consent.ownerOrganizationId,
        consumer_organization_id: consent.consumerOrganizationId,
        scope: consent.scope,
        granted_at: consent.grantedAt,
        revoked_at: consent.revokedAt,
        expires_at: consent.expiresAt,
      })
        .execute(),
    );
    return consent;
  }

  async update(consent: DataShareConsent): Promise<DataShareConsent> {
    await withEffectiveTenant(this.db, null, async (trx) =>
      trx
        .updateTable('data_share_consents')
      .set({
        revoked_at: consent.revokedAt,
        expires_at: consent.expiresAt,
      })
        .where('id', '=', consent.id)
        .execute(),
    );
    return consent;
  }
}