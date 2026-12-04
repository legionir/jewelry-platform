/**
 * Gold Ledger context — پورت‌های خروجی application.
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 *
 * قرارداد append-only: MetalMovementRepository فقط append و خواندن دارد؛
 * هیچ update یا delete در این پورت وجود ندارد.
 */

import type { MetalAccount } from '../domain/metal-account.js';
import type { MetalMovement } from '../domain/movement.js';

/** پورت دسترسی به حساب‌های فلز (tenant-scoped). */
export interface MetalAccountRepository {
  create(account: MetalAccount): Promise<MetalAccount>;
  findById(organizationId: string, id: string): Promise<MetalAccount | null>;
  findByCode(organizationId: string, code: string): Promise<MetalAccount | null>;
  listByOrganization(organizationId: string): Promise<MetalAccount[]>;
}

/**
 * پورت دفتر حرکات فلز — فقط append و خواندن.
 *
 * عمداً هیچ update/delete/remove در این interface نیست تا append-only بودن
 * دفتر در سطح تایپ تضمین شود. اصلاح فقط با append یک حرکت معکوس ممکن است.
 */
export interface MetalMovementRepository {
  /** افزودن یک ردیف جدید به دفتر (تنها عملیات نوشتن). */
  append(movement: MetalMovement): Promise<MetalMovement>;
  findById(organizationId: string, id: string): Promise<MetalMovement | null>;
  /** همه حرکات یک حساب به ترتیب زمان ثبت. */
  listByAccount(organizationId: string, accountId: string): Promise<MetalMovement[]>;
  /** حرکت معکوسی که به حرکت داده‌شده اشاره می‌کند (برای idempotency). */
  findReversalOf(organizationId: string, movementId: string): Promise<MetalMovement | null>;
}

/** ساعت سیستم (تزریج‌شده تا تست‌ها زمان‌محور باشند). */
export interface Clock {
  now(): Date;
}

/** تولید شناسه یکتا (تزریج‌شده تا تست‌ها قابل پیش‌بینی باشند). */
export interface IdGenerator {
  generate(): string;
}

/** پیاده‌سازی پیش‌فرض ساعت و شناسه برای production. */
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };
