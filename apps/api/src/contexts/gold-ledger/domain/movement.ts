/**
 * Gold Ledger context — entity «حرکت فلز» (MetalMovement).
 *
 * دفتر حرکات append-only است: هیچ update یا delete وجود ندارد. اصلاح یک
 * حرکت فقط با ثبت یک حرکت معکوس (reversal) انجام می‌شود که خودش یک ردیف
 * جدید در دفتر است و به حرکت اصلی ارجاع می‌دهد.
 *
 * فرمول محوری:
 *   fineGoldEquivalentG = weightG × fineness / 1000
 *
 * وزن همیشه string گرم (NUMERIC(20,6)) و محاسبه با integer میکروگرم انجام
 * می‌شود؛ هرگز float.
 */

import {
  AlreadyReversedError,
  CannotReverseReversalError,
  InvalidFinenessError,
  InvalidWeightError,
} from './errors.js';
import { computeFineGoldEquivalentG, parseWeightG } from './weight.js';

/** جهت حرکت فلز. */
export const MOVEMENT_DIRECTIONS = ['debit', 'credit'] as const;

/** جهت دفتر دارایی: debit موجودی را افزایش می‌دهد و credit آن را کاهش می‌دهد. */
export type MovementDirection = (typeof MOVEMENT_DIRECTIONS)[number];

/** دلایل مجاز حرکت فلز. */
export const MOVEMENT_REASONS = [
  'purchase',
  'sale',
  'production_issue',
  'production_return',
  'transfer_in',
  'transfer_out',
  'adjustment',
  'opening',
  'reversal',
] as const;

/** دلیل حرکت فلز. */
export type MovementReason = (typeof MOVEMENT_REASONS)[number];

/** نوع سند مرجع حرکت. */
export const MOVEMENT_REFERENCE_TYPES = [
  'invoice',
  'order',
  'work_order',
  'transfer',
  'adjustment',
  'manual',
] as const;

/** نوع سند مرجع حرکت. */
export type MovementReferenceType = (typeof MOVEMENT_REFERENCE_TYPES)[number];

/** entity حرکت فلز (ردیف دفتر append-only). */
export interface MetalMovement {
  readonly id: string;
  readonly organizationId: string;
  readonly accountId: string;
  readonly direction: MovementDirection;
  /** وزن به‌صورت string گرم (NUMERIC(20,6))؛ هرگز float. */
  readonly weightG: string;
  /** عیار بر مبنای 1000. */
  readonly fineness: number;
  /** معادل طلای خالص = weightG × fineness / 1000. */
  readonly fineGoldEquivalentG: string;
  readonly reason: MovementReason;
  readonly referenceType: MovementReferenceType;
  readonly referenceId: string | null;
  /** کلید idempotency درخواست ثبت، در صورت ارسال. */
  readonly idempotencyKey: string | null;
  /** اگر این حرکت معکوسِ حرکت دیگری است، شناسه حرکت اصلی. */
  readonly reversalOfId: string | null;
  readonly postedAt: Date;
  readonly postedBy: string;
  readonly createdAt: Date;
}

/** داده لازم برای ثبت حرکت جدید. */
export interface CreateMovementInput {
  id: string;
  organizationId: string;
  accountId: string;
  direction: MovementDirection;
  weightG: string;
  fineness: number;
  reason: MovementReason;
  referenceType: MovementReferenceType;
  referenceId?: string | null;
  idempotencyKey?: string | null;
  postedAt?: Date;
  postedBy: string;
  createdAt?: Date;
}

/**
 * ساخت حرکت فلز با محاسبه و ذخیره fineGoldEquivalentG.
 *
 * وزن باید مثبت باشد؛ جهت (debit/credit) معنا را حمل می‌کند، نه علامت وزن.
 */
export function createMovement(input: CreateMovementInput): MetalMovement {
  if (!Number.isInteger(input.fineness) || input.fineness < 1 || input.fineness > 1000) {
    throw new InvalidFinenessError(input.fineness);
  }
  // parseWeightG وزن نامعتبر (منفی/قالب بد) را با InvalidWeightError رد می‌کند.
  if (parseWeightG(input.weightG) <= 0n) {
    throw new InvalidWeightError(input.weightG);
  }
  const fineGoldEquivalentG = computeFineGoldEquivalentG(input.weightG, input.fineness);
  const postedAt = input.postedAt ?? new Date();

  return {
    id: input.id,
    organizationId: input.organizationId,
    accountId: input.accountId,
    direction: input.direction,
    weightG: input.weightG,
    fineness: input.fineness,
    fineGoldEquivalentG,
    reason: input.reason,
    referenceType: input.referenceType,
    referenceId: input.referenceId ?? null,
    idempotencyKey: input.idempotencyKey ?? null,
    reversalOfId: null,
    postedAt,
    postedBy: input.postedBy,
    createdAt: input.createdAt ?? postedAt,
  };
}

/** داده لازم برای ساخت حرکت معکوس. */
export interface CreateReversalInput {
  id: string;
  original: MetalMovement;
  /** آیا حرکت اصلی قبلاً معکوس شده است؟ (بررسی idempotency) */
  alreadyReversed: boolean;
  postedAt?: Date;
  postedBy: string;
  createdAt?: Date;
}

/**
 * ساخت حرکت معکوس برای یک حرکت اصلی.
 *
 * - جهت برعکس می‌شود (debit ↔ credit).
 * - وزن، عیار و fineGoldEquivalentG دقیقاً همان حرکت اصلی می‌مانند تا اثر
 *   آن روی موجودی صفر شود.
 * - reversalOfId به حرکت اصلی اشاره می‌کند و reason همیشه 'reversal' است.
 * - idempotent: اگر حرکت اصلی قبلاً معکوس شده باشد AlreadyReversedError.
 * - حرکت معکوس خودش قابل معکوس شدن نیست (CannotReverseReversalError).
 */
export function createReversal(input: CreateReversalInput): MetalMovement {
  const { original } = input;
  if (original.reversalOfId !== null) {
    throw new CannotReverseReversalError(original.id);
  }
  if (input.alreadyReversed) {
    throw new AlreadyReversedError(original.id);
  }
  const postedAt = input.postedAt ?? new Date();

  return {
    id: input.id,
    organizationId: original.organizationId,
    accountId: original.accountId,
    direction: original.direction === 'credit' ? 'debit' : 'credit',
    weightG: original.weightG,
    fineness: original.fineness,
    fineGoldEquivalentG: original.fineGoldEquivalentG,
    reason: 'reversal',
    referenceType: original.referenceType,
    referenceId: original.referenceId,
    idempotencyKey: null,
    reversalOfId: original.id,
    postedAt,
    postedBy: input.postedBy,
    createdAt: input.createdAt ?? postedAt,
  };
}
