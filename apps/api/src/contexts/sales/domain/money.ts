/**
 * Sales context — کمک‌تابع‌های مقدار پولی/اعشاری.
 *
 * ریال (BIGINT منطقی) و تعداد/وزن هرگز float نیستند: رشتهٔ اعشاری با حداکثر
 * ۶ رقم اعشار و محاسبات bigint در مقیاس 1e6. قیمت هر خط در لحظهٔ ثبت snapshot
 * می‌شود؛ تغییر قیمت master اسناد قبلی را تغییر نمی‌دهد.
 */

import { InvalidMoneyError } from './errors.js';

/** الگوی مقدار اعشاری غیرمنفی. */
const MONEY_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/;

/** مقیاس ذخیره‌سازی (۶ رقم اعشار). */
export const MONEY_SCALE = 1_000_000n;

export function parseScaledMoney(value: string, field: string): bigint {
  if (typeof value !== 'string' || !MONEY_PATTERN.test(value)) {
    throw new InvalidMoneyError(field, String(value));
  }
  const [whole, fraction = ''] = value.split('.');
  const padded = `${fraction}000000`.slice(0, 6);
  return BigInt(whole ?? '0') * MONEY_SCALE + BigInt(padded);
}

export function formatScaledMoney(scaled: bigint): string {
  const whole = scaled / MONEY_SCALE;
  const fraction = (scaled % MONEY_SCALE).toString().padStart(6, '0').replace(/0+$/, '');
  return fraction.length === 0 ? whole.toString() : `${whole}.${fraction}`;
}

/** اعتبارسنجی غیرمنفی و نرمال‌سازی. */
export function assertNonNegativeMoney(value: string, field: string): string {
  return formatScaledMoney(parseScaledMoney(value, field));
}

/** اعتبارسنجی بزرگ‌تر از صفر. */
export function assertPositiveMoney(value: string, field: string): string {
  const scaled = parseScaledMoney(value, field);
  if (scaled <= 0n) {
    throw new InvalidMoneyError(field, String(value));
  }
  return formatScaledMoney(scaled);
}

/** ضرب تعداد در قیمت واحد. */
export function multiplyMoney(quantity: string, unitPrice: string): string {
  const product = (parseScaledMoney(quantity, 'quantity') * parseScaledMoney(unitPrice, 'unitPriceRial')) / MONEY_SCALE;
  return formatScaledMoney(product);
}

/** جمع مبالغ. */
export function sumMoney(values: readonly string[]): string {
  const total = values.reduce((acc, value) => acc + parseScaledMoney(value, 'totalRial'), 0n);
  return formatScaledMoney(total);
}

/** جمع دو مقدار. */
export function addMoney(a: string, b: string): string {
  return formatScaledMoney(parseScaledMoney(a, 'a') + parseScaledMoney(b, 'b'));
}

/** مقایسه: ۱ اگر a>b، صفر اگر برابر، ۱- اگر a<b. */
export function compareMoney(a: string, b: string): number {
  const diff = parseScaledMoney(a, 'a') - parseScaledMoney(b, 'b');
  return diff > 0n ? 1 : diff < 0n ? -1 : 0;
}
