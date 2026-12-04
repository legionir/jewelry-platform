/**
 * Inventory context — حسابداری وزن (integer micrograms، هرگز float).
 *
 * وزن همیشه به‌صورت string (NUMERIC(20,6) گرم) نگهداری می‌شود.
 * محاسبات در integer micrograms (BigInt) انجام می‌شود.
 * SCALE = 1_000_000 یعنی ۱ گرم = ۱٬۰۰۰٬۰۰۰ میکروگرم.
 */

import { InventoryError } from './errors.js';

const SCALE = 1_000_000n;
const WEIGHT_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/;

/** تبدیل string گرم به BigInt میکروگرم. */
export function parseWeightG(weightG: string): bigint {
  if (typeof weightG !== 'string' || !WEIGHT_PATTERN.test(weightG)) {
    throw new InventoryError('INVALID_WEIGHT', `وزن نامعتبر است: ${weightG}`);
  }
  const dotIndex = weightG.indexOf('.');
  if (dotIndex === -1) {
    return BigInt(weightG) * SCALE;
  }
  const whole = weightG.slice(0, dotIndex);
  let fraction = weightG.slice(dotIndex + 1);
  fraction = fraction.padEnd(6, '0');
  return BigInt(whole) * SCALE + BigInt(fraction);
}

/** تبدیل BigInt میکروگرم به string گرم. */
export function formatWeightG(micrograms: bigint): string {
  if (micrograms < 0n) {
    throw new InventoryError('INVALID_WEIGHT', `وزن منفی مجاز نیست: ${micrograms}`);
  }
  const whole = micrograms / SCALE;
  const fraction = micrograms % SCALE;
  if (fraction === 0n) {
    return whole.toString();
  }
  let fracStr = fraction.toString().padStart(6, '0');
  fracStr = fracStr.replace(/0+$/, '');
  return `${whole.toString()}.${fracStr}`;
}

/** جمع دو وزن string. */
export function addWeightG(left: string, right: string): string {
  return formatWeightG(parseWeightG(left) + parseWeightG(right));
}

/** تفریق دو وزن string (اگر منفی شود خطا). */
export function subtractWeightG(left: string, right: string): string {
  const result = parseWeightG(left) - parseWeightG(right);
  if (result < 0n) {
    throw new InventoryError('INVALID_WEIGHT', `تفریق وزن منفی شد: ${left} - ${right}`);
  }
  return formatWeightG(result);
}

/** مقایسه دو وزن string: -1, 0, 1. */
export function compareWeightG(left: string, right: string): number {
  const a = parseWeightG(left);
  const b = parseWeightG(right);
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** آیا وزن بزرگتر از صفر است. */
export function isPositiveWeightG(weightG: string): boolean {
  return parseWeightG(weightG) > 0n;
}
