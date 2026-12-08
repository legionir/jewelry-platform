/**
 * Financial Accounting context — حسابداری مبلغ به‌صورت عدد صحیح ریال.
 *
 * هر مقدار مالی یک عدد صحیح ریال است که در TypeScript به‌صورت string
 * نگهداری می‌شود (در PostgreSQL ستون آن numeric(20,0) است). هیچ محاسبه
 * مالی با floating point انجام نمی‌شود؛ همه تبدیل‌ها از طریق BigInt می‌گذرند.
 */

import { FinancialError } from './errors.js';

/** الگوی عدد صحیح ده‌دهی بدون علامت، بدون جداکننده و بدون بخش اعشاری. */
const AMOUNT_PATTERN = /^(?:0|[1-9]\d*)$/;

/** تبدیل string عدد صحیح ریال به BigInt. */
export function parseAmountRial(amount: string): bigint {
  if (typeof amount !== 'string' || !AMOUNT_PATTERN.test(amount)) {
    throw new FinancialError(
      'INVALID_AMOUNT',
      `مبلغ باید عدد صحیح ریال به‌صورت string باشد: ${String(amount)}`,
      422,
    );
  }
  return BigInt(amount);
}

/** تبدیل BigInt به string عدد صحیح ریال (مقدار منفی رد می‌شود). */
export function formatAmountRial(amount: bigint): string {
  if (amount < 0n) {
    throw new FinancialError('INVALID_AMOUNT', 'مبلغ نمی‌تواند منفی باشد.');
  }
  return amount.toString();
}

/** تبدیل BigInt به string عدد صحیح ریال با امکان علامت منفی (برای مانده‌های صاف). */
export function formatSignedAmountRial(amount: bigint): string {
  return amount < 0n ? `-${(-amount).toString()}` : amount.toString();
}

/** جمع مجموع مبالغ به‌صورت string عدد صحیح ریال. */
export function sumAmountRial(amounts: readonly string[]): string {
  return formatAmountRial(
    amounts.reduce<bigint>((total, amount) => total + parseAmountRial(amount), 0n),
  );
}

/** آیا مبلغ از صفر بزرگ‌تر است؟ */
export function isPositiveAmountRial(amount: string): boolean {
  return parseAmountRial(amount) > 0n;
}
