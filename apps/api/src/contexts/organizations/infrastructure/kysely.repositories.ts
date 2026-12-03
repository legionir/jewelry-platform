/**
 * Organizations context — پیاده‌سازی Kysely پورت‌های repository.
 *
 * نکات امنیتی:
 * - هیچ ورودی کاربر با string interpolation در SQL جایگذاری نمی‌شود؛ همه
 *   مقادیر از طریق query builder به‌صورت پارامتر bind می‌شوند.
 * - جداول tenant-scoped (organization_locations، organization_capabilities)
 *   فقط داخل `withTenant` اجرا می‌شوند تا RLS با `SET LOCAL` فعال باشد.
 *
 * NOTE: این پیاده‌سازی برای production است و در تست‌ها استفاده نمی‌شود؛
 * تست‌ها از نسخه in-memory استفاده می‌کنند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withTenant } from '@jip/database';
import type { Organization } from '../domain/organization.js';
import type { OrganizationLocation } from '../domain/location.js';
import type { Capability, OrganizationCapability } from '../domain/capability.js';
import type {
  CapabilityRepository,
  LocationRepository,
  OrganizationProfilePatch,
  OrganizationRepository,
} from '../application/ports.js';

/** نگاشت ردیف organizations به entity دامنه. */
function toOrganization(row: {
  id: string;
  name: string;
  slug: string;
  type: Organization['type'];
  status: Organization['status'];
  created_at: Date;
  updated_at: Date;
}): Organization {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    type: row.type,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** repository سازمان‌ها روی Kysely (جدول organizations — سطح پلتفرم). */
export class KyselyOrganizationRepository implements OrganizationRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async findById(id: string): Promise<Organization | null> {
    const row = await this.db
      .selectFrom('organizations')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    return row ? toOrganization(row) : null;
  }

  async findBySlug(slug: string): Promise<Organization | null> {
    const row = await this.db
      .selectFrom('organizations')
      .selectAll()
      .where('slug', '=', slug)
      .executeTakeFirst();
    return row ? toOrganization(row) : null;
  }

  async create(organization: Organization): Promise<Organization> {
    await this.db
      .insertInto('organizations')
      .values({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        type: organization.type,
        status: organization.status,
      })
      .execute();
    return organization;
  }

  async updateProfile(
    id: string,
    patch: OrganizationProfilePatch,
  ): Promise<Organization | null> {
    if (Object.keys(patch).length === 0) {
      return this.findById(id);
    }
    await this.db
      .updateTable('organizations')
      .set({
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.type !== undefined ? { type: patch.type } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        updated_at: new Date(),
      })
      .where('id', '=', id)
      .execute();
    return this.findById(id);
  }
}

/** repository شعبه‌ها روی Kysely (جدول tenant-scoped organization_locations). */
export class KyselyLocationRepository implements LocationRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async listByOrganization(organizationId: string): Promise<OrganizationLocation[]> {
    return withTenant(this.db, organizationId, async (trx) =>
      trx
        .selectFrom('organization_locations')
        .selectAll()
        .where('organization_id', '=', organizationId)
        .execute()
        .then((rows) => rows.map(toLocation)),
    );
  }

  async findById(
    organizationId: string,
    locationId: string,
  ): Promise<OrganizationLocation | null> {
    return withTenant(this.db, organizationId, async (trx) => {
      const row = await trx
        .selectFrom('organization_locations')
        .selectAll()
        .where('id', '=', locationId)
        .executeTakeFirst();
      return row ? toLocation(row) : null;
    });
  }

  async create(location: OrganizationLocation): Promise<OrganizationLocation> {
    return withTenant(this.db, location.organizationId, async (trx) => {
      if (location.isPrimary) {
        await trx
          .updateTable('organization_locations')
          .set({ is_primary: false })
          .where('organization_id', '=', location.organizationId)
          .execute();
      }
      await trx
        .insertInto('organization_locations')
        .values({
          id: location.id,
          organization_id: location.organizationId,
          name: location.name,
          address: location.address,
          city: location.city,
          province: location.province,
          is_primary: location.isPrimary,
        })
        .execute();
      return location;
    });
  }

  async setPrimary(
    organizationId: string,
    locationId: string,
  ): Promise<OrganizationLocation | null> {
    return withTenant(this.db, organizationId, async (trx) => {
      const row = await trx
        .selectFrom('organization_locations')
        .selectAll()
        .where('id', '=', locationId)
        .executeTakeFirst();
      if (row === undefined) {
        return null;
      }
      await trx
        .updateTable('organization_locations')
        .set({ is_primary: false })
        .where('organization_id', '=', organizationId)
        .execute();
      await trx
        .updateTable('organization_locations')
        .set({ is_primary: true })
        .where('id', '=', locationId)
        .execute();
      return toLocation({ ...row, is_primary: true });
    });
  }
}

/** repository قابلیت‌ها روی Kysely (جدول tenant-scoped organization_capabilities). */
export class KyselyCapabilityRepository implements CapabilityRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async listByOrganization(organizationId: string): Promise<OrganizationCapability[]> {
    return withTenant(this.db, organizationId, async (trx) =>
      trx
        .selectFrom('organization_capabilities')
        .selectAll()
        .where('organization_id', '=', organizationId)
        .execute()
        .then((rows) =>
          rows.map((row) => ({
            id: row.id,
            organizationId: row.organization_id,
            capability: row.capability as Capability,
            grantedAt: row.granted_at,
          })),
        ),
    );
  }

  async grant(capability: OrganizationCapability): Promise<OrganizationCapability> {
    return withTenant(this.db, capability.organizationId, async (trx) => {
      const existing = await trx
        .selectFrom('organization_capabilities')
        .selectAll()
        .where('organization_id', '=', capability.organizationId)
        .where('capability', '=', capability.capability)
        .executeTakeFirst();
      if (existing !== undefined) {
        return {
          id: existing.id,
          organizationId: existing.organization_id,
          capability: existing.capability as Capability,
          grantedAt: existing.granted_at,
        };
      }
      await trx
        .insertInto('organization_capabilities')
        .values({
          id: capability.id,
          organization_id: capability.organizationId,
          capability: capability.capability,
        })
        .execute();
      return capability;
    });
  }

  async revoke(organizationId: string, capability: Capability): Promise<boolean> {
    return withTenant(this.db, organizationId, async (trx) => {
      const result = await trx
        .deleteFrom('organization_capabilities')
        .where('organization_id', '=', organizationId)
        .where('capability', '=', capability)
        .executeTakeFirst();
      return Number(result.numDeletedRows) > 0;
    });
  }
}

/** نگاشت ردیف organization_locations به entity دامنه. */
function toLocation(row: {
  id: string;
  organization_id: string;
  name: string;
  address: string | null;
  city: string | null;
  province: string | null;
  is_primary: boolean;
  created_at: Date;
}): OrganizationLocation {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    address: row.address,
    city: row.city,
    province: row.province,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
  };
}
