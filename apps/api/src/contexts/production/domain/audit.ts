/**
 * Production context — دفتر ثبت رویدادهای حسابرسی‌پذیر تولید.
 *
 * هر ورودی یک hash زنجیره‌ای دارد؛ ورودی بعدی hash ورودی قبلی را شامل می‌شود
 * تا حذف یا جابه‌جایی رویدادها قابل تشخیص باشد. دفتر append-only است و
 * توقف/انصراف/بستن دستور تولید بدون ورودی audit پذیرفته نمی‌شود.
 */

import { createHash } from 'node:crypto';

import { InvalidProductionAuditError } from './errors.js';

/** رویدادهای قابل ثبت در دفتر audit تولید. */
export type ProductionAuditAction =
  | 'production_order.created'
  | 'production_order.released'
  | 'production_order.status_changed'
  | 'production_order.cancelled'
  | 'production_order.closed'
  | 'bom.version_created'
  | 'routing.version_created'
  | 'karigar.created'
  | 'karigar.rate_set'
  | 'work_order.created'
  | 'work_order.released'
  | 'work_order.operation_status_changed'
  | 'work_order.cancelled'
  | 'job_ticket.created'
  | 'job_ticket.material_issued'
  | 'job_ticket.material_returned'
  | 'job_ticket.material_consumed'
  | 'job_ticket.material_scrapped'
  | 'job_ticket.closed'
  | 'work_order.qc_accepted'
  | 'work_order.qc_rejected'
  | 'work_order.finished_goods_received';

/** جزئیات قابل ثبت در یک ورودی audit. */
export type ProductionAuditDetails = Readonly<Record<string, string | number | boolean>>;

/** یک ورودی audit تولید. */
export interface ProductionAuditEntry {
  readonly id: string;
  readonly organizationId: string;
  readonly action: ProductionAuditAction;
  readonly entityType: string;
  readonly entityId: string;
  readonly actorId: string;
  readonly occurredAt: Date;
  readonly details: ProductionAuditDetails;
  readonly previousHash: string | null;
  readonly hash: string;
}

/** ورودی ساخت یک ورودی audit. */
export interface CreateProductionAuditInput {
  readonly id: string;
  readonly organizationId: string;
  readonly action: ProductionAuditAction;
  readonly entityType: string;
  readonly entityId: string;
  readonly actorId: string;
  readonly occurredAt: Date;
  readonly details?: ProductionAuditDetails;
}

function assertNonEmpty(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidProductionAuditError(`فیلد «${field}» در audit تولید نامعتبر است.`);
  }
}

/** ساخت ورودی audit با hash زنجیره‌ای. */
export function createProductionAuditEntry(
  input: CreateProductionAuditInput,
  previous: ProductionAuditEntry | null = null,
): ProductionAuditEntry {
  assertNonEmpty(input.id, 'id');
  assertNonEmpty(input.organizationId, 'organizationId');
  assertNonEmpty(input.entityType, 'entityType');
  assertNonEmpty(input.entityId, 'entityId');
  assertNonEmpty(input.actorId, 'actorId');
  if (Number.isNaN(input.occurredAt.getTime())) {
    throw new InvalidProductionAuditError('زمان audit تولید نامعتبر است.');
  }

  const details = input.details ?? {};
  const payload = [
    previous?.hash ?? 'GENESIS',
    input.action,
    input.entityType,
    input.entityId,
    input.actorId,
    input.occurredAt.toISOString(),
    JSON.stringify(details),
  ].join('|');
  const hash = createHash('sha256').update(payload).digest('hex');

  return {
    id: input.id,
    organizationId: input.organizationId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    actorId: input.actorId,
    occurredAt: input.occurredAt,
    details,
    previousHash: previous?.hash ?? null,
    hash,
  };
}

/** آخرین ورودی یک فهرست audit (برای ادامهٔ زنجیره). */
export function latestProductionAuditEntry(
  entries: readonly ProductionAuditEntry[],
): ProductionAuditEntry | null {
  if (entries.length === 0) {
    return null;
  }
  return entries.reduce((latest, entry) =>
    entry.occurredAt.getTime() >= latest.occurredAt.getTime() ? entry : latest,
  );
}

/** بررسی صحت زنجیرهٔ hash یک فهرست audit. */
export function verifyProductionAuditChain(entries: readonly ProductionAuditEntry[]): boolean {
  let previous: ProductionAuditEntry | null = null;
  for (const entry of entries) {
    const expected = createProductionAuditEntry(
      {
        id: entry.id,
        organizationId: entry.organizationId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        actorId: entry.actorId,
        occurredAt: entry.occurredAt,
        details: entry.details,
      },
      previous,
    );
    if (expected.hash !== entry.hash) {
      return false;
    }
    previous = entry;
  }
  return true;
}
