/**
 * Production context — نسخهٔ Routing (مسیر تولید).
 *
 * Routing نسخه‌دار و immutable است: هر تغییر نسخهٔ جدید می‌سازد و نسخهٔ قبلی
 * دست‌نخورده می‌ماند. هر عملیات یک sequence یکتا، نوع عملیات، مرکز کار و
 * زمان استاندارد/آماده‌سازی دارد.
 */

import { InvalidRoutingError } from './errors.js';
import { assertNonNegativeDecimal, assertPositiveDecimal } from './decimal.js';

/** نوع عملیات تولید. */
export type OperationType =
  | 'casting'
  | 'sawing'
  | 'filing'
  | 'soldering'
  | 'setting'
  | 'polishing'
  | 'plating'
  | 'assembly'
  | 'quality_check'
  | 'packaging';

const OPERATION_TYPES: readonly OperationType[] = [
  'casting',
  'sawing',
  'filing',
  'soldering',
  'setting',
  'polishing',
  'plating',
  'assembly',
  'quality_check',
  'packaging',
];

/** آیا رشتهٔ داده‌شده یک نوع عملیات مجاز است؟ */
export function isOperationType(value: string): value is OperationType {
  return (OPERATION_TYPES as readonly string[]).includes(value);
}

/** یک عملیات در routing. */
export interface RoutingOperation {
  /** ترتیب اجرا؛ یکتا و مثبت. */
  readonly sequence: number;
  readonly operationType: OperationType;
  readonly workCenterId: string;
  /** زمان استاندارد اجرا برای یک واحد محصول (دقیقه). */
  readonly standardMinutes: string;
  /** زمان آماده‌سازی (دقیقه) — یک‌بار برای هر batch. */
  readonly setupMinutes: string;
}

/** نسخهٔ routing. */
export interface Routing {
  readonly id: string;
  readonly organizationId: string;
  readonly productId: string;
  readonly version: number;
  readonly operations: readonly RoutingOperation[];
  readonly validFrom: Date;
  readonly validTo: Date | null;
  readonly createdAt: Date;
  readonly createdBy: string;
}

/** ورودی ساخت نسخهٔ routing. */
export interface CreateRoutingInput {
  readonly id: string;
  readonly organizationId: string;
  readonly productId: string;
  readonly version: number;
  readonly operations: readonly RoutingOperation[];
  readonly validFrom: Date;
  readonly validTo?: Date | null;
  readonly createdAt: Date;
  readonly createdBy: string;
}

/** اعتبارسنجی یک عملیات routing و بازگرداندن شکل نرمال‌شده. */
export function normalizeRoutingOperation(operation: RoutingOperation): RoutingOperation {
  if (!Number.isInteger(operation.sequence) || operation.sequence < 1) {
    throw new InvalidRoutingError(`sequence عملیات نامعتبر است: ${operation.sequence}`);
  }
  if (!OPERATION_TYPES.includes(operation.operationType)) {
    throw new InvalidRoutingError(`نوع عملیات نامعتبر است: ${operation.operationType}`);
  }
  if (typeof operation.workCenterId !== 'string' || operation.workCenterId.trim().length === 0) {
    throw new InvalidRoutingError('شناسهٔ مرکز کار عملیات الزامی است.');
  }
  return {
    sequence: operation.sequence,
    operationType: operation.operationType,
    workCenterId: operation.workCenterId.trim(),
    standardMinutes: assertPositiveDecimal(operation.standardMinutes, 'standardMinutes'),
    setupMinutes: assertNonNegativeDecimal(operation.setupMinutes, 'setupMinutes'),
  };
}

/** ساخت نسخهٔ routing با اعتبارسنجی کامل. */
export function createRouting(input: CreateRoutingInput): Routing {
  if (typeof input.productId !== 'string' || input.productId.trim().length === 0) {
    throw new InvalidRoutingError('شناسهٔ محصول routing الزامی است.');
  }
  if (!Number.isInteger(input.version) || input.version < 1) {
    throw new InvalidRoutingError(`شمارهٔ نسخهٔ routing نامعتبر است: ${input.version}`);
  }
  if (!Array.isArray(input.operations) || input.operations.length === 0) {
    throw new InvalidRoutingError('routing باید حداقل یک عملیات داشته باشد.');
  }
  if (Number.isNaN(input.validFrom.getTime())) {
    throw new InvalidRoutingError('تاریخ شروع اعتبار routing نامعتبر است.');
  }
  if (input.validTo !== undefined && input.validTo !== null) {
    if (Number.isNaN(input.validTo.getTime())) {
      throw new InvalidRoutingError('تاریخ پایان اعتبار routing نامعتبر است.');
    }
    if (input.validTo.getTime() <= input.validFrom.getTime()) {
      throw new InvalidRoutingError('تاریخ پایان اعتبار routing باید بعد از شروع باشد.');
    }
  }
  if (typeof input.createdBy !== 'string' || input.createdBy.trim().length === 0) {
    throw new InvalidRoutingError('سازندهٔ نسخهٔ routing الزامی است.');
  }

  const operations = input.operations.map(normalizeRoutingOperation);
  const sequences = new Set<number>();
  for (const operation of operations) {
    if (sequences.has(operation.sequence)) {
      throw new InvalidRoutingError(`sequence تکراری در routing: ${operation.sequence}`);
    }
    sequences.add(operation.sequence);
  }
  operations.sort((a, b) => a.sequence - b.sequence);

  return {
    id: input.id,
    organizationId: input.organizationId,
    productId: input.productId.trim(),
    version: input.version,
    operations,
    validFrom: input.validFrom,
    validTo: input.validTo ?? null,
    createdAt: input.createdAt,
    createdBy: input.createdBy,
  };
}

/** آیا نسخهٔ routing در لحظهٔ مشخص معتبر است؟ */
export function isRoutingEffectiveAt(routing: Routing, at: Date): boolean {
  if (at.getTime() < routing.validFrom.getTime()) {
    return false;
  }
  if (routing.validTo !== null && at.getTime() >= routing.validTo.getTime()) {
    return false;
  }
  return true;
}

/**
 * ساخت نسخهٔ بعدی routing از روی نسخهٔ قبلی.
 *
 * نسخهٔ قبلی تغییر نمی‌کند؛ فقط یک نسخهٔ جدید با شمارهٔ بعدی ساخته می‌شود و
 * نسخهٔ قبلی در لحظهٔ validFrom نسخهٔ جدید بسته می‌شود.
 */
export function createNextRoutingVersion(
  previous: Routing,
  input: {
    readonly id: string;
    readonly operations: readonly RoutingOperation[];
    readonly validFrom: Date;
    readonly createdAt: Date;
    readonly createdBy: string;
  },
): { readonly previous: Routing; readonly next: Routing } {
  if (input.validFrom.getTime() <= previous.validFrom.getTime()) {
    throw new InvalidRoutingError(
      'بازهٔ اعتبار نسخهٔ جدید routing باید بعد از نسخهٔ قبلی شروع شود.',
    );
  }
  const next = createRouting({
    id: input.id,
    organizationId: previous.organizationId,
    productId: previous.productId,
    version: previous.version + 1,
    operations: input.operations,
    validFrom: input.validFrom,
    validTo: previous.validTo,
    createdAt: input.createdAt,
    createdBy: input.createdBy,
  });
  const closedPrevious: Routing = { ...previous, validTo: input.validFrom };
  return { previous: closedPrevious, next };
}

/** مجموع زمان استاندارد عملیات برای یک تعداد مشخص (دقیقه، به‌صورت رشته). */
export function totalStandardMinutes(routing: Routing, quantity: number): string {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new InvalidRoutingError(`تعداد برای محاسبهٔ زمان نامعتبر است: ${quantity}`);
  }
  let total = 0n;
  for (const operation of routing.operations) {
    const [whole, fraction = ''] = operation.standardMinutes.split('.');
    const scaled = BigInt(whole ?? '0') * 1_000_000n + BigInt(`${fraction}000000`.slice(0, 6));
    total += scaled * BigInt(quantity);
  }
  const whole = total / 1_000_000n;
  const fraction = (total % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '');
  return fraction.length === 0 ? `${whole}` : `${whole}.${fraction}`;
}
