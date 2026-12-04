/**
 * Gold Ledger — دستکاریِ دقیق وزن بدون floating-point.
 *
 * وزن‌ها در این context هرگز float نیستند: NUMERIC(20,6) در PostgreSQL
 * و string در TypeScript. هر محاسبه با integer میکروگرم (BigInt) انجام می‌شود
 * تا خطای گمبستگیِ floating-point وارد دفتر وز نشود.
 */

import { InvalidFinenessError, InvalidWeightError } from './errors.js';

/** مقیاس ذخیره‌سازی: 1 gram = 1_000_000 میکروگرم. */
const SCALE = 1_000_000n;

/** الگوی اعتبارسنجی وزن: عدد غیربی‌های، حداکثر ۶ رقم اعشار. */
const WEIGHT_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/;

/** تبدیل string وزن به integer میکروگرم. خطا اگر وزن نامعتبر باشد. */
export function parseWeightG(weightG: string): bigint {
  if (typeof weightG !== 'string' || !WEIGHT_PATTERN.test(weightG)) {
    throw new InvalidWeightError(weightG);
  }
  const [whole, fraction = ''] = weightG.split('.');
  const padded = fraction.padEnd(6, '0');
  return BigInt(whole) * SCALE + BigInt(padded);
}

/** تبدیل integer میکروگرم به string وزن (همیشه با ۶ رقم اعشار). */
export function formatWeightG(micrograms: bigint): string {
  if (micrograms < 0n) {
    throw new InvalidWeightError(String(micrograms));
  }
  const whole = micrograms / SCALE;
  const fraction = (micrograms % SCALE).toString().padStart(6, '0').replace(/0+$/, '');
  return fraction.length === 0 ? whole.toString() : `${whole.toString()}.${fraction}`;
}

/** جمع دو وزن (string) بدون float. */
export function addWeightG(left: string, right: string): string {
  return formatWeightG(parseWeightG(left) + parseWeightG(right));
}

/** تفاضل دو وزن (string) بدون float؛ نتیجه نمی‌تواند منفی باشد. */
export function subtractWeightG(left: string, right: string): string {
  const difference = parseWeightG(left) - parseWeightG(right);
  if (difference < 0n) {
    throw new InvalidWeightError(`نتیجهٔ تفاضل منفی است: ${left} - ${right}`);
  }
  return formatWeightG(difference);
}

/**
 * محاسبهٔ fine-gold-equivalent بر اساس فرمول محوری:
 *   fineGoldEquivalentG = netMetalWeightG × fineness / 1000
 *
 * محاسبه در integer میکروگرم انجام می‌شود و نتیجه به نزدیک‌ترین
 * میکروگرم گرد می‌شود (هرگز float).
 */
export function computeFineGoldEquivalentG(weightG: string, fineness: number): string {
  if (!Number.isInteger(fineness) || fineness < 1 || fineness > 1000) {
    throw new InvalidFinenessError(fineness);
  }
  const micrograms = parseWeightG(weightG) * BigInt(fineness);
  const rounded = (micrograms + 500n) / 1000n;
  return formatWeightG(rounded);
}
