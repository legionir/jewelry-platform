/**
 * Audit context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند.
 */

import type { AuditEvent } from '../domain/audit-event.js';
import type { AuditRepository } from '../application/ports.js';

/** repository رویداد حسابرسی در حافظه. */
export class InMemoryAuditRepository implements AuditRepository {
  private readonly events = new Map<string, AuditEvent>();

  async create(event: AuditEvent): Promise<AuditEvent> {
    this.events.set(event.id, event);
    return event;
  }

  async findById(id: string): Promise<AuditEvent | null> {
    return this.events.get(id) ?? null;
  }

  async listByOrganization(
    organizationId: string,
    options?: {
      action?: string;
      entityType?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ items: AuditEvent[]; total: number }> {
    let items = Array.from(this.events.values()).filter(
      (e) => e.organizationId === organizationId,
    );

    if (options?.action !== undefined) {
      items = items.filter((e) => e.action === options.action);
    }
    if (options?.entityType !== undefined) {
      items = items.filter((e) => e.entityType === options.entityType);
    }

    // جدیدترین اول.
    items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const total = items.length;
    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? 50;
    const page = items.slice(offset, offset + limit);

    return { items: page, total };
  }
}
