/**
 * Audit context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { AuditEvent } from '../domain/audit-event.js';

/** پورت تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}

/** پورت دسترسی به رویدادهای حسابرسی. */
export interface AuditRepository {
  create(event: AuditEvent): Promise<AuditEvent>;
  findById(id: string): Promise<AuditEvent | null>;
  listByOrganization(
    organizationId: string,
    options?: {
      action?: string;
      entityType?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ items: AuditEvent[]; total: number }>;
}
