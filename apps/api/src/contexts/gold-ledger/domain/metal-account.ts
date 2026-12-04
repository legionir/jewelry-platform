/**
 * Gold Ledger context — entity «حساب فلز» (MetalAccount).
 *
 * حساب فلز یک شیفت/کانال نگهداری فلز است (مثلاً «انبار طلای ۱۸ عیار»).
 * هر حساب به یک سازمان (tenant) تعلق دارد و کد آن در سازمان یکتاست.
 *
 * موجودی (balance) هرگز به‌صورت فیلد ذخیره‌شده نگهداری نمی‌شود؛ از روی
 * دفتر حرکات (append-only) محاسبه می‌شود.
 */

import {
  InvalidFinenessError,
  InvalidMetalAccountCodeError,
  InvalidMetalAccountNameError,
} from './errors.js';
import { addWeightG, formatWeightG, parseWeightG } from './weight.js';
import type { MetalMovement } from './movement.js';

/** فلزهای پشتیبانی‌شده. */
export const METAL_TYPES = ['gold', 'silver', 'platinum'] as const;

/** نوع فلز حساب. */
export type MetalType = (typeof METAL_TYPES)[number];

/** قواعد اعتبارسنجی کد و نام حساب فلز. */
export const METAL_ACCOUNT_CODE_MAX_LENGTH = 64;
export const METAL_ACCOUNT_NAME_MIN_LENGTH = 2;
export const METAL_ACCOUNT_NAME_MAX_LENGTH = 200;
/** فقط حروف لاتین کوچک، اعداد و خط تیره؛ شروع و پایان با حرف/عدد. */
export const METAL_ACCOUNT_CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** entity حساب فلز. */
export interface MetalAccount {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly metal: MetalType;
  /** عیار بر مبنای 1000 (مثلاً 750 یعنی ۷۵٪). */
  readonly fineness: number;
  readonly isActive: boolean;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت حساب فلز جدید. */
export interface CreateMetalAccountData {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  metal: MetalType;
  fineness: number;
  isActive?: boolean;
  createdAt?: Date;
}

/** نرمال‌سازی کد: حذف فاصله لبه‌ها و تبدیل به حروف کوچک. */
export function normalizeMetalAccountCode(code: string): string {
  return code.trim().toLowerCase();
}

/** آیا کد حساب فلز از نظر قالب معتبر است؟ (یکتایی در repository بررسی می‌شود) */
export function isValidMetalAccountCode(code: string): boolean {
  return (
    code.length > 0 &&
    code.length <= METAL_ACCOUNT_CODE_MAX_LENGTH &&
    METAL_ACCOUNT_CODE_PATTERN.test(code)
  );
}

/** آیا عیار معتبر است؟ (integer بین 1 و 1000 بر مبنای 1000) */
export function isValidFineness(fineness: number): boolean {
  return Number.isInteger(fineness) && fineness >= 1 && fineness <= 1000;
}

/** ساخت حساب فلز با اعتبارسنجی کد، نام و عیار. */
export function createMetalAccount(input: CreateMetalAccountData): MetalAccount {
  const code = normalizeMetalAccountCode(input.code);
  if (!isValidMetalAccountCode(code)) {
    throw new InvalidMetalAccountCodeError(input.code);
  }
  if (!isValidFineness(input.fineness)) {
    throw new InvalidFinenessError(input.fineness);
  }
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name.length < METAL_ACCOUNT_NAME_MIN_LENGTH || name.length > METAL_ACCOUNT_NAME_MAX_LENGTH) {
    throw new InvalidMetalAccountNameError();
  }

  return {
    id: input.id,
    organizationId: input.organizationId,
    code,
    name,
    metal: input.metal,
    fineness: input.fineness,
    isActive: input.isActive ?? true,
    createdAt: input.createdAt ?? new Date(),
  };
}

/** موجودی محاسبه‌شده یک حساب فلز از روی دفتر حرکات. */
export interface MetalBalance {
  /** وزن خالص (بدون در نظر گرفتن عیار) به‌صورت string گرم. */
  readonly weightG: string;
  /** معادل طلای خالص به‌صورت string گرم. */
  readonly fineGoldEquivalentG: string;
  /** تعداد حرکات منظورشده در محاسبه. */
  readonly movementCount: number;
}

/**
 * محاسبه موجودی حساب از روی حرکات:
 *   weightG = Σ(credit) − Σ(debit)
 *   fineGoldEquivalentG = Σ(credit.fine) − Σ(debit.fine)
 *
 * موجودی می‌تواند منفی باشد (مثلاً بدهی فلز به دیگری) و در آن صورت
 * با علامت منفی و بدون float برگردانده می‌شود.
 */
export function computeBalance(movements: readonly MetalMovement[]): MetalBalance {
  let weightMicrograms = 0n;
  let fineMicrograms = 0n;
  for (const movement of movements) {
    const sign = movement.direction === 'debit' ? 1n : -1n;
    weightMicrograms += sign * parseWeightG(movement.weightG);
    fineMicrograms += sign * parseWeightG(movement.fineGoldEquivalentG);
  }
  return {
    weightG: formatSignedWeightG(weightMicrograms),
    fineGoldEquivalentG: formatSignedWeightG(fineMicrograms),
    movementCount: movements.length,
  };
}

/** جمع دو وزن string بدون float (برای جمع موجودی‌ها). */
export function sumWeightsG(weights: readonly string[]): string {
  return weights.reduce<string>((total, weight) => addWeightG(total, weight), '0.000000');
}

/** تبدیل میکروگرم به string وزن با علامت اختیاری (بدون float). */
function formatSignedWeightG(micrograms: bigint): string {
  if (micrograms < 0n) {
    return `-${formatWeightG(-micrograms)}`;
  }
  return formatWeightG(micrograms);
}
