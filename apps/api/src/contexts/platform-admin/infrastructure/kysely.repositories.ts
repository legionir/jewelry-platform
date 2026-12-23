/**
 * Platform-admin — پیاده‌سازی Kysely برای tenant registry.
 *
 * منبع حقیقت «سازمان‌ها» جدول `organizations` است؛ `tenant_records` فقط
 * فراداده سطح پلتفرم (پلن، وضعیت تعلیق) را نگه می‌دارد. list() اجتماع
 * هر دو را برمی‌گرداند تا سازمان‌هایی که از مسیر عادی ساخته شده‌اند هم در
 * پنل ادمین دیده شوند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import type { TenantRecord, TenantStatus } from '../domain/tenant.js';
import type { TenantRepository } from '../application/ports.js';

function toRecord(row: {
  organization_id: string;
  name: string;
  plan_code: string;
  status: string;
  suspend_reason: string | null;
  created_at: Date;
  updated_at: Date;
}): TenantRecord {
  return {
    organizationId: row.organization_id,
    name: row.name,
    planCode: row.plan_code.length > 0 ? row.plan_code : 'default',
    status: row.status === 'suspended' ? 'suspended' : 'active',
    suspendReason: row.suspend_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class KyselyTenantRepository implements TenantRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async upsert(record: TenantRecord): Promise<TenantRecord> {
    const existing = await this.db
      .selectFrom('tenant_records')
      .selectAll()
      .where('organization_id', '=', record.organizationId)
      .executeTakeFirst();

    if (existing !== undefined) {
      const updated = await this.db
        .updateTable('tenant_records')
        .set({
          name: record.name,
          plan_code: record.planCode,
          status: record.status,
          suspend_reason: record.suspendReason,
          updated_at: record.updatedAt,
        })
        .where('organization_id', '=', record.organizationId)
        .returningAll()
        .executeTakeFirstOrThrow();
      return toRecord(updated);
    }

    const inserted = await this.db
      .insertInto('tenant_records')
      .values({
        organization_id: record.organizationId,
        name: record.name,
        plan_code: record.planCode,
        status: record.status,
        suspend_reason: record.suspendReason,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return toRecord(inserted);
  }

  async findById(organizationId: string): Promise<TenantRecord | null> {
    const row = await this.db
      .selectFrom('tenant_records')
      .selectAll()
      .where('organization_id', '=', organizationId)
      .executeTakeFirst();
    if (row !== undefined) {
      return toRecord(row);
    }
    // سازمانی که هنوز رکورد پلتفرمی ندارد: از organizations ساخته می‌شود.
    const org = await this.db
      .selectFrom('organizations')
      .selectAll()
      .where('id', '=', organizationId)
      .executeTakeFirst();
    if (org === undefined) {
      return null;
    }
    return {
      organizationId: org.id,
      name: org.name,
      planCode: 'default',
      status: org.status === 'suspended' ? 'suspended' : 'active',
      suspendReason: null,
      createdAt: org.created_at,
      updatedAt: org.updated_at,
    };
  }

  async list(status?: TenantStatus): Promise<TenantRecord[]> {
    const orgs = await this.db.selectFrom('organizations').selectAll().execute();
    const records = await this.db.selectFrom('tenant_records').selectAll().execute();
    const byOrg = new Map(records.map((r) => [r.organization_id, r]));

    const result: TenantRecord[] = orgs.map((org) => {
      const rec = byOrg.get(org.id);
      if (rec !== undefined) {
        return toRecord(rec);
      }
      return {
        organizationId: org.id,
        name: org.name,
        planCode: 'default',
        status: org.status === 'suspended' ? 'suspended' : 'active',
        suspendReason: null,
        createdAt: org.created_at,
        updatedAt: org.updated_at,
      };
    });

    // رکوردهای پلتفرمی که سازمان متناظرشان حذف شده هم دیده شوند.
    for (const rec of records) {
      if (!orgs.some((o) => o.id === rec.organization_id)) {
        result.push(toRecord(rec));
      }
    }

    const filtered = status === undefined ? result : result.filter((t) => t.status === status);
    return filtered.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
}
