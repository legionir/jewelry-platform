/**
 * Outbox context — پیاده‌سازی Kysely پورت‌های repository (tenant-scoped).
 *
 * همه‌ی عملیات داخل `withTenant` اجرا می‌شوند تا RLS روی
 * `app.current_organization_id` اعمال شود. هیچ ورودی کاربر با string
 * interpolation در SQL جایگذاری نمی‌شود؛ همه مقادیر به‌صورت پارامتر bind می‌شوند.
 */

import type { Kysely } from 'kysely';
import type { Database, OutboxStatus as DbOutboxStatus } from '@jip/database';
import { withEffectiveTenant, withPlatformScope } from '../../shared/infrastructure/tenant-db.js';
import type { OutboxMessage } from '../domain/outbox-message.js';
import type { InboxMessage } from '../domain/inbox-message.js';
import type {
  InboxRepository,
  OutboxRepository,
} from '../application/ports.js';

/** نگاشت رکورد DB به entity پیام خارج (با envelope). */
function outboxMessageToDomain(row: {
  id: string;
  organization_id: string | null;
  topic: string;
  event_type: string | null;
  schema_version: number;
  payload: unknown;
  occurred_at: Date | null;
  actor_id: string | null;
  correlation_id: string | null;
  causation_id: string | null;
  aggregate_version: number | null;
  status: string;
  attempts: number;
  available_at: Date;
  processed_at: Date | null;
  created_at: Date;
}): OutboxMessage {
  return {
    id: row.id,
    organizationId: row.organization_id,
    topic: row.topic,
    eventType: row.event_type ?? row.topic,
    schemaVersion: row.schema_version ?? 1,
    payload: row.payload,
    occurredAt: row.occurred_at ?? row.created_at,
    actorId: row.actor_id,
    correlationId: row.correlation_id,
    causationId: row.causation_id,
    aggregateVersion: row.aggregate_version,
    status: row.status as OutboxMessage['status'],
    attempts: row.attempts,
    availableAt: row.available_at,
    processedAt: row.processed_at,
    createdAt: row.created_at,
  };
}

/** نگاشت رکورد DB به entity پیام داخل. */
function inboxMessageToDomain(row: {
  id: string;
  message_id: string;
  topic: string;
  payload: unknown;
  processed_at: Date | null;
  created_at: Date;
}): InboxMessage {
  return {
    id: row.id,
    messageId: row.message_id,
    topic: row.topic,
    payload: row.payload,
    processedAt: row.processed_at,
    createdAt: row.created_at,
  };
}

/** ساخت repository پیام خارج روی Kysely (tenant-scoped). */
export function createKyselyOutboxRepository(
  db: Kysely<Database>,
): OutboxRepository {
  return {
    async create(message: OutboxMessage): Promise<OutboxMessage> {
      return withEffectiveTenant(db, message.organizationId, async (trx) => {
        const inserted = await trx
          .insertInto('outbox_messages')
          .values({
            id: message.id,
            organization_id: message.organizationId,
            topic: message.topic,
            event_type: message.eventType,
            schema_version: message.schemaVersion,
            payload: message.payload,
            occurred_at: message.occurredAt,
            actor_id: message.actorId,
            correlation_id: message.correlationId,
            causation_id: message.causationId,
            aggregate_version: message.aggregateVersion,
            status: message.status as unknown as DbOutboxStatus,
            attempts: message.attempts,
            available_at: message.availableAt,
            processed_at: message.processedAt,
            created_at: message.createdAt,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        return outboxMessageToDomain(inserted);
      });
    },

    async findById(id: string): Promise<OutboxMessage | null> {
      return withPlatformScope(db, async (trx) => {
        const row = await trx
          .selectFrom('outbox_messages')
          .selectAll()
          .where('id', '=', id)
          .executeTakeFirst();
        return row ? outboxMessageToDomain(row) : null;
      });
    },

    async listPending(
      options?: { limit?: number; offset?: number },
    ): Promise<{ items: OutboxMessage[]; total: number }> {
      const now = new Date();
      return withPlatformScope(db, async (trx) => {
        const rows = await trx
          .selectFrom('outbox_messages')
          .selectAll()
          .where('status', '=', 'pending')
          .where('available_at', '<=', now)
          .orderBy('available_at', 'asc')
          .limit(options?.limit ?? 50)
          .offset(options?.offset ?? 0)
          .execute();

        const [{ count }] = await trx
          .selectFrom('outbox_messages')
          .select(({ fn }) => fn.countAll().as('count'))
          .where('status', '=', 'pending')
          .where('available_at', '<=', now)
          .execute();

        return {
          items: rows.map(outboxMessageToDomain),
          total: Number(count),
        };
      });
    },

    async update(message: OutboxMessage): Promise<OutboxMessage> {
      return withEffectiveTenant(db, message.organizationId, async (trx) => {
        const updated = await trx
          .updateTable('outbox_messages')
          .set({
            status: message.status as unknown as DbOutboxStatus,
            attempts: message.attempts,
            available_at: message.availableAt,
            processed_at: message.processedAt,
          })
          .where('id', '=', message.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        return outboxMessageToDomain(updated);
      });
    },
  };
}

/** ساخت repository پیام داخل روی Kysely (tenant-scoped). */
export function createKyselyInboxRepository(
  db: Kysely<Database>,
): InboxRepository {
  return {
    async create(message: InboxMessage): Promise<InboxMessage> {
      return withEffectiveTenant(db, null, async (trx) => {
        const inserted = await trx
          .insertInto('inbox_messages')
          .values({
            id: message.id,
            message_id: message.messageId,
            topic: message.topic,
            payload: message.payload,
            processed_at: message.processedAt,
            created_at: message.createdAt,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        return inboxMessageToDomain(inserted);
      });
    },

    async findById(id: string): Promise<InboxMessage | null> {
      const row = await db
        .selectFrom('inbox_messages')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row ? inboxMessageToDomain(row) : null;
    },

    async findByMessageId(messageId: string): Promise<InboxMessage | null> {
      const row = await db
        .selectFrom('inbox_messages')
        .selectAll()
        .where('message_id', '=', messageId)
        .executeTakeFirst();
      return row ? inboxMessageToDomain(row) : null;
    },

    async listUnprocessed(
      options?: { limit?: number; offset?: number },
    ): Promise<{ items: InboxMessage[]; total: number }> {
      const rows = await db
        .selectFrom('inbox_messages')
        .selectAll()
        .where('processed_at', 'is', null)
        .orderBy('created_at', 'asc')
        .limit(options?.limit ?? 50)
        .offset(options?.offset ?? 0)
        .execute();

      const [{ count }] = await db
        .selectFrom('inbox_messages')
        .select(({ fn }) => fn.countAll().as('count'))
        .where('processed_at', 'is', null)
        .execute();

      return {
        items: rows.map(inboxMessageToDomain),
        total: Number(count),
      };
    },

    async update(message: InboxMessage): Promise<InboxMessage> {
      return withEffectiveTenant(db, null, async (trx) => {
        const updated = await trx
          .updateTable('inbox_messages')
          .set({
            processed_at: message.processedAt,
          })
          .where('id', '=', message.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        return inboxMessageToDomain(updated);
      });
    },
  };
}
