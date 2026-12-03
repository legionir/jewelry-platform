/**
 * Outbox context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { OutboxMessage } from '../domain/outbox-message.js';
import type { InboxMessage } from '../domain/inbox-message.js';

/** پورت تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}

/** پورت دسترسی به پیام‌های خارج. */
export interface OutboxRepository {
  create(message: OutboxMessage): Promise<OutboxMessage>;
  findById(id: string): Promise<OutboxMessage | null>;
  listPending(
    options?: { limit?: number; offset?: number },
  ): Promise<{ items: OutboxMessage[]; total: number }>;
  update(message: OutboxMessage): Promise<OutboxMessage>;
}

/** پورت دسترسی به پیام‌های داخل. */
export interface InboxRepository {
  create(message: InboxMessage): Promise<InboxMessage>;
  findById(id: string): Promise<InboxMessage | null>;
  findByMessageId(messageId: string): Promise<InboxMessage | null>;
  listUnprocessed(
    options?: { limit?: number; offset?: number },
  ): Promise<{ items: InboxMessage[]; total: number }>;
  update(message: InboxMessage): Promise<InboxMessage>;
}
