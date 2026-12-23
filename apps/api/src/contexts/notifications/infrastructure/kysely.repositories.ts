/**
 * Notifications — پیاده‌سازی Kysely روی جدول notifications (migration 023).
 *
 * معنای فیلترها عیناً مثل نسخهٔ in-memory است:
 *  - userId === undefined → همهٔ اعلان‌های سازمان (شخصی + سازمانی)
 *  - userId === null → فقط اعلان‌های سازمانی (user_id IS NULL)
 *  - userId رشته → فقط همان کاربر
 * related به RLS: هر عملیات داخل withEffectiveTenant سازمان انجام می‌شود.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { Notification, NotificationType } from '../domain/notification.js';
import type {
  NotificationListFilter,
  NotificationPage,
  NotificationRepository,
} from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const str = (v: unknown): string => String(v);
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const date = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)));
const optDate = (v: unknown): Date | null =>
  v === null || v === undefined ? null : v instanceof Date ? v : new Date(String(v));

function toNotification(r: Row): Notification {
  const data = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  return {
    id: str(r.id), organizationId: str(r.organization_id), userId: optStr(r.user_id),
    type: str(r.type) as NotificationType, title: str(r.title), body: str(r.body),
    data: (data ?? {}) as Record<string, unknown>, readAt: optDate(r.read_at),
    createdAt: date(r.created_at),
  };
}

function values(n: Notification): Record<string, unknown> {
  return {
    id: n.id, organization_id: n.organizationId, user_id: n.userId, type: n.type,
    title: n.title, body: n.body, data: JSON.stringify(n.data), read_at: n.readAt,
    created_at: n.createdAt,
  };
}

function normalizeLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isInteger(limit) || limit < 1) return DEFAULT_LIMIT;
  return Math.min(limit, MAX_LIMIT);
}
function normalizeOffset(offset: number | undefined): number {
  if (offset === undefined || !Number.isInteger(offset) || offset < 0) return 0;
  return offset;
}

export class KyselyNotificationRepository implements NotificationRepository {
  constructor(private readonly d: Db) {}

  async create(notification: Notification): Promise<Notification> {
    await withEffectiveTenant(this.d, notification.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('notifications')
        .values(values(notification) as never).execute();
    });
    return notification;
  }

  async findById(organizationId: string, id: string): Promise<Notification | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('notifications').selectAll()
        .where('id', '=', id).where('organization_id', '=', organizationId).executeTakeFirst());
    return row === undefined ? null : toNotification(row as Row);
  }

  async save(notification: Notification): Promise<Notification> {
    await withEffectiveTenant(this.d, notification.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, created_at: _created, ...rest } = values(notification);
      await (trx as unknown as Db).updateTable('notifications').set(rest as never)
        .where('id', '=', notification.id).execute();
    });
    return notification;
  }

  async saveMany(notifications: readonly Notification[]): Promise<Notification[]> {
    for (const notification of notifications) {
      await this.save(notification);
    }
    return [...notifications];
  }

  async list(organizationId: string, filter: NotificationListFilter = {}): Promise<NotificationPage> {
    const limit = normalizeLimit(filter.limit);
    const offset = normalizeOffset(filter.offset);
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      let query = db.selectFrom('notifications')
        .where('organization_id', '=', organizationId);
      if (filter.unreadOnly === true) query = query.where('read_at', 'is', null);
      if (filter.userId !== undefined) {
        query = filter.userId === null
          ? query.where('user_id', 'is', null)
          : query.where('user_id', '=', filter.userId);
      }
      const counted = await query.select((eb) => eb.fn.countAll<string>().as('count'))
        .executeTakeFirst();
      const total = Number(counted?.count ?? 0);
      const rows = await query.selectAll()
        .orderBy('created_at', 'desc').limit(limit).offset(offset).execute();
      return { items: rows.map((r) => toNotification(r as Row)), total, limit, offset };
    });
  }

  async countUnread(organizationId: string, userId?: string | null): Promise<number> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      let query = (trx as unknown as Db).selectFrom('notifications')
        .where('organization_id', '=', organizationId).where('read_at', 'is', null);
      if (userId !== undefined && userId !== null) query = query.where('user_id', '=', userId);
      const row = await query.select((eb) => eb.fn.countAll<string>().as('count')).executeTakeFirst();
      return Number(row?.count ?? 0);
    });
  }
}
