/**
 * Outbox context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند.
 */

import type { OutboxMessage } from '../domain/outbox-message.js';
import type { InboxMessage } from '../domain/inbox-message.js';
import type {
  InboxRepository,
  OutboxRepository,
} from '../application/ports.js';

/** repository پیام خارج در حافظه. */
export class InMemoryOutboxRepository implements OutboxRepository {
  private readonly messages = new Map<string, OutboxMessage>();

  async create(message: OutboxMessage): Promise<OutboxMessage> {
    this.messages.set(message.id, message);
    return message;
  }

  async findById(id: string): Promise<OutboxMessage | null> {
    return this.messages.get(id) ?? null;
  }

  async listPending(
    options?: { limit?: number; offset?: number },
  ): Promise<{ items: OutboxMessage[]; total: number }> {
    const items = Array.from(this.messages.values()).filter(
      (m) => m.status === 'pending',
    );
    const total = items.length;
    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? 50;
    const page = items.slice(offset, offset + limit);
    return { items: page, total };
  }

  async update(message: OutboxMessage): Promise<OutboxMessage> {
    this.messages.set(message.id, message);
    return message;
  }
}

/** repository پیام داخل در حافظه. */
export class InMemoryInboxRepository implements InboxRepository {
  private readonly messages = new Map<string, InboxMessage>();
  private readonly byMessageId = new Map<string, string>();

  async create(message: InboxMessage): Promise<InboxMessage> {
    this.messages.set(message.id, message);
    this.byMessageId.set(message.messageId, message.id);
    return message;
  }

  async findById(id: string): Promise<InboxMessage | null> {
    return this.messages.get(id) ?? null;
  }

  async findByMessageId(messageId: string): Promise<InboxMessage | null> {
    const id = this.byMessageId.get(messageId);
    return id === undefined ? null : this.messages.get(id) ?? null;
  }

  async listUnprocessed(
    options?: { limit?: number; offset?: number },
  ): Promise<{ items: InboxMessage[]; total: number }> {
    const items = Array.from(this.messages.values()).filter(
      (m) => m.processedAt === null,
    );
    const total = items.length;
    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? 50;
    const page = items.slice(offset, offset + limit);
    return { items: page, total };
  }

  async update(message: InboxMessage): Promise<InboxMessage> {
    this.messages.set(message.id, message);
    return message;
  }
}
