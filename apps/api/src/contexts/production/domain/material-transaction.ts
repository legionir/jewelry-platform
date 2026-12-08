/**
 * Production context — entity «رویداد مصرف/ضایعات مواد» (MaterialTransaction).
 *
 * این دفتر append-only است: هر مصرف یا ضایعات مواد یک ردیف جداگانه ثبت
 * می‌شود و هیچ update/delete وجود ندارد. هر رویداد به یک خط مواد (line) در
 * یک Job Ticket ارجاع می‌دهد و به سازمان (tenant) محدود می‌شود.
 *
 * فرمول محوری: برای هر خط مواد، مجموع (مصرف + ضایعات + برگشت) هرگز نباید از
 * مقدار تحویل‌شده (issued) تجاوز کند.
 */

import {
  InvalidMaterialTransactionError,
  MaterialOverdrawError,
} from './errors.js';
import { assertPositiveDecimal, formatDecimal, parseDecimal } from './decimal.js';

/** نوع رویداد ثبت مواد. */
export const MATERIAL_TRANSACTION_TYPES = ['consumption', 'scrap'] as const;

/** نوع رویداد ثبت مواد: مصرف یا ضایعات. */
export type MaterialTransactionType = (typeof MATERIAL_TRANSACTION_TYPES)[number];

/** یک رویداد مصرف/ضایعات مواد (ردیف دفتر append-only). */
export interface MaterialTransaction {
  readonly id: string;
  readonly organizationId: string;
  readonly jobTicketId: string;
  /** شناسه خط مواد در Job Ticket. */
  readonly lineId: string;
  readonly materialId: string;
  readonly type: MaterialTransactionType;
  /** مقدار دقیق اعشاری به‌صورت string (NUMERIC(20,6))؛ هرگز float. */
  readonly quantity: string;
  readonly actorId: string;
  readonly occurredAt: Date;
  readonly createdAt: Date;
  readonly idempotencyKey: string;
}

/** ورودی ساخت یک رویداد مصرف/ضایعات مواد. */
export interface CreateMaterialTransactionInput {
  readonly id: string;
  readonly organizationId: string;
  readonly jobTicketId: string;
  readonly lineId: string;
  readonly materialId: string;
  readonly type: MaterialTransactionType;
  readonly quantity: string;
  readonly actorId: string;
  readonly occurredAt: Date;
  readonly idempotencyKey: string;
}

function assertNonEmpty(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidMaterialTransactionError(`فیلد «${field}» در رویداد مواد نامعتبر است.`);
  }
}

function assertValidDate(value: Date, field: string): void {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new InvalidMaterialTransactionError(`تاریخ «${field}» نامعتبر است.`);
  }
}

/** ساخت رویداد مصرف/ضایعات مواد (اعتبارسنجی ساختار و مقدار). */
export function createMaterialTransaction(input: CreateMaterialTransactionInput): MaterialTransaction {
  assertNonEmpty(input.id, 'id');
  assertNonEmpty(input.organizationId, 'organizationId');
  assertNonEmpty(input.jobTicketId, 'jobTicketId');
  assertNonEmpty(input.lineId, 'lineId');
  assertNonEmpty(input.materialId, 'materialId');
  assertNonEmpty(input.actorId, 'actorId');
  if (!MATERIAL_TRANSACTION_TYPES.includes(input.type)) {
    throw new InvalidMaterialTransactionError(`نوع رویداد مواد «${input.type}» نامعتبر است.`);
  }
  const quantity = assertPositiveDecimal(input.quantity, 'quantity');
  assertValidDate(input.occurredAt, 'occurredAt');

  return {
    id: input.id,
    organizationId: input.organizationId,
    jobTicketId: input.jobTicketId,
    lineId: input.lineId,
    materialId: input.materialId.trim(),
    type: input.type,
    quantity,
    actorId: input.actorId,
    occurredAt: input.occurredAt,
    createdAt: input.occurredAt,
    idempotencyKey: input.idempotencyKey,
  };
}

/** آیا دو رویداد همان بار معنایی را دارند؟ (برای idempotency). */
export function sameTransactionPayload(
  a: MaterialTransaction,
  b: Pick<MaterialTransaction, 'type' | 'lineId' | 'materialId' | 'quantity'>,
): boolean {
  return (
    a.type === b.type &&
    a.lineId === b.lineId &&
    a.materialId === b.materialId &&
    parseDecimal(a.quantity, 'quantity') === parseDecimal(b.quantity, 'quantity')
  );
}

/**
 * بررسی تجاوز از مقدار تحویل‌شده برای یک خط مواد.
 *
 * مجموع (برگشت + مصرف/ضایعات قبلی + مقداری که الان ثبت می‌شود) نباید از issued
 * تجاوز کند. در صورت تجاوز خطای MaterialOverdrawError پرتاب می‌شود.
 */
export function assertWithinIssueAllowance(params: {
  lineId: string;
  issuedQuantity: string;
  returnedQuantity: string;
  /** مجموع مصرف/ضایعات قبلاً ثبت‌شده برای این خط. */
  spentQuantity: string;
  requestedQuantity: string;
}): void {
  const issued = parseDecimal(params.issuedQuantity, 'issuedQuantity');
  const used =
    parseDecimal(params.returnedQuantity, 'returnedQuantity') +
    parseDecimal(params.spentQuantity, 'spentQuantity') +
    parseDecimal(params.requestedQuantity, 'requestedQuantity');
  if (used > issued) {
    throw new MaterialOverdrawError(params.lineId, formatDecimal(issued), formatDecimal(used));
  }
}
