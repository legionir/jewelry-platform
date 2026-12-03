/**
 * Audit context — پیاده‌سازی Kysely پورت‌های repository (tenant-scoped).
 *
 * همه‌ی عملیات داخل `withTenant` اجرا می‌شوند تا RLS روی
 * `app.current_organization_id` اعمال شود. هیچ ورودی کاربر با string
 * interpolation در SQL جایگذاری نمی‌شود؛ همه مقادیر به‌صورت پارامتر bind می‌شوند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withTenant } from '@jip/database';
import type { AuditEvent } from '../domain/audit-event.js';
import type { AuditRepository } from '../application/ports.js';

/** نگاشت رکورد DB به entity رویداد حسابرسی. */
function auditEventToDomain(row: {
  id: string;
  organization_id: string | null;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  payload: unknown;
  created_at: Date;
}): AuditEvent {
  return {
    id: row.id,
    organizationId: row.organization_id,
    actorUserId: row.actor_user_id,
    action: row.action as AuditEvent['action'],
    entityType: row.entity_type,
    entityId: row.entity_id,
    payload: row.payload,
    createdAt: row.created_at,
  };
}

/** ساخت repository رویداد حسابرسی روی Kysely (tenant-scoped). */
export function createKyselyAuditRepository(
  db: Kysely<Database>,
): AuditRepository {
  return {
    async create(event: AuditEvent): Promise<AuditEvent> {
      return withTenant(db, event.organizationId ?? '00000000-0000-0000-0000-000000000000', async (trx) => {
        const inserted = await trx
          .insertInto('audit_events')
          .values({
            id: event.id,
            organization_id: event.organizationId,
            actor_user_id: event.actorUserId,
            action: event.action,
            entity_type: event.entityType,
            entity_id: event.entityId,
            payload: event.payload,
            created_at: event.createdAt,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        return auditEventToDomain(inserted);
      });
    },

    async findById(id: string): Promise<AuditEvent | null> {
      const row = await db
        .selectFrom('audit_events')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row ? auditEventToDomain(row) : null;
    },

    async listByOrganization(
      organizationId: string,
      options?: {
        action?: string;
        entityType?: string;
        limit?: number;
        offset?: number;
      },
    ): Promise<{ items: AuditEvent[]; total: number }> {
      return withTenant(db, organizationId, async (trx) => {
        let query = trx.selectFrom('audit_events').selectAll();
        if (options?.action !== undefined) {
          query = query.where('action', '=', options.action);
        }
        if (options?.entityType !== undefined) {
          query = query.where('entity_type', '=', options.entityType);
        }

        const [{ count }] = await trx
          .selectFrom('audit_events')
          .select(({ fn }) => fn.countAll().as('count'))
          .where('organization_id', '=', organizationId)
          .execute();
        const total = Number(count);

        const rows = await query
          .orderBy('created_at', 'desc')
          .limit(options?.limit ?? 50)
          .offset(options?.offset ?? 0)
          .execute();

        return { items: rows.map(auditEventToDomain), total };
      });
    },
  };
}
