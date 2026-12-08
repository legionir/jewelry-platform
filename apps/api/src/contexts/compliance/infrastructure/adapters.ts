/**
 * Compliance context — پیاده‌سازی in-memory/stub پورت‌های adapter.
 *
 * این پیاده‌سازی‌ها برای تست و توسعه محلی استفاده می‌شوند و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کنند. رفتار شکست قابل کنترل است
 * تا مسیرهای موفق/ناموفق در تست‌ها پوشش داده شود.
 */

import type {
  PaymentPort,
  PaymentChargeResult,
  RatePort,
  RateQuoteResult,
  SmsPort,
  SmsSendResult,
  TaxPort,
  TaxQuoteResult,
} from '../application/ports.js';
import {
  InvalidSmsRecipientError,
  PaymentAmountOutOfBoundsError,
  InvalidRateValueError,
} from '../domain/errors.js';

/** تنظیمات stub پیامک. */
export interface InMemorySmsOptions {
  /** وقتی true باشد، همه ارسال‌ها شکست می‌خورند. */
  readonly failAll?: boolean;
}

/** پیاده‌سازی in-memory پورت پیامک (stub). */
export class InMemorySmsAdapter implements SmsPort {
  readonly sent: { to: string; text: string; at: Date }[] = [];
  private counter = 0;

  constructor(private readonly options: InMemorySmsOptions = {}) {}

  async send(input: { readonly to: string; readonly text: string }): Promise<SmsSendResult> {
    if (this.options.failAll) {
      return { accepted: false, providerMessageId: null };
    }
    if (!/^09\d{9}$/.test(input.to)) {
      throw new InvalidSmsRecipientError(input.to);
    }
    this.counter += 1;
    this.sent.push({ to: input.to, text: input.text, at: new Date() });
    return { accepted: true, providerMessageId: `sms-${this.counter}` };
  }
}

/** تنظیمات stub درگاه پرداخت. */
export interface InMemoryPaymentOptions {
  /** سقف مبلغ مجاز (decimal رشته). */
  readonly maxAmount?: string;
  /** وقتی true باشد، همه پرداخت‌ها شکست می‌خورند. */
  readonly failAll?: boolean;
}

/** پیاده‌سازی in-memory پورت درگاه پرداخت (stub). */
export class InMemoryPaymentAdapter implements PaymentPort {
  readonly charges: {
    amount: string;
    currency: string;
    reference: string;
    at: Date;
  }[] = [];
  private counter = 0;

  constructor(private readonly options: InMemoryPaymentOptions = {}) {}

  async charge(input: {
    readonly amount: string;
    readonly currency: string;
    readonly reference: string;
  }): Promise<PaymentChargeResult> {
    if (this.options.failAll) {
      return { accepted: false, transactionId: null };
    }
    const max = this.options.maxAmount ?? '1000000000.00';
    if (compareMoney(input.amount, max) > 0) {
      throw new PaymentAmountOutOfBoundsError(input.amount);
    }
    this.counter += 1;
    this.charges.push({ ...input, at: new Date() });
    return { accepted: true, transactionId: `pay-${this.counter}` };
  }
}

/** تنظیمات stub سرویس مالیات. */
export interface InMemoryTaxOptions {
  /** نرخ مالیات به‌صورت decimal (مثلاً "0.09"). */
  readonly rate?: string;
  /** وقتی true باشد، همه استعلام‌ها شکست می‌خورند. */
  readonly failAll?: boolean;
}

/** پیاده‌سازی in-memory پورت مالیات (stub). */
export class InMemoryTaxAdapter implements TaxPort {
  readonly quotes: { taxableAmount: string; at: Date }[] = [];

  constructor(private readonly options: InMemoryTaxOptions = {}) {}

  async quote(input: {
    readonly organizationId: string;
    readonly taxableAmount: string;
  }): Promise<TaxQuoteResult> {
    if (this.options.failAll) {
      throw new Error('tax provider unavailable');
    }
    const rate = this.options.rate ?? '0.09';
    const taxAmount = multiplyByRate(input.taxableAmount, rate);
    this.quotes.push({ taxableAmount: input.taxableAmount, at: new Date() });
    return { taxAmount, rate };
  }
}

/** تنظیمات stub استعلام نرخ. */
export interface InMemoryRateOptions {
  /** نرخ پایه (decimal رشته). */
  readonly baseRate?: string;
  /** وقتی true باشد، همه استعلام‌ها شکست می‌خورند. */
  readonly failAll?: boolean;
}

/** پیاده‌سازی in-memory پورت استعلام نرخ (stub). */
export class InMemoryRateAdapter implements RatePort {
  readonly quotes: { currency: string; at: Date }[] = [];
  private counter = 0;

  constructor(private readonly options: InMemoryRateOptions = {}) {}

  async quote(input: { readonly currency: string }): Promise<RateQuoteResult> {
    if (this.options.failAll) {
      throw new Error('rate provider unavailable');
    }
    const rate = this.options.baseRate ?? '3500000';
    if (!/^\d+(\.\d{1,4})?$/.test(rate) || Number(rate) <= 0) {
      throw new InvalidRateValueError(rate);
    }
    this.counter += 1;
    this.quotes.push({ currency: input.currency, at: new Date() });
    return {
      rate,
      currency: input.currency,
      fetchedAt: new Date(Date.now() + this.counter),
    };
  }
}

/** مقایسه دو مبلغ decimal (−1، 0، 1). */
function compareMoney(a: string, b: string): number {
  const centsA = toCents(a);
  const centsB = toCents(b);
  if (centsA < centsB) return -1;
  if (centsA > centsB) return 1;
  return 0;
}

function toCents(value: string): bigint {
  const [intPart, fracPart = ''] = value.split('.');
  const frac = (fracPart + '00').slice(0, 2);
  return BigInt(intPart) * 100n + BigInt(frac);
}

/** ضرب مبلغ در نرخ decimal با گرد کردن به 2 رقم اعشار. */
function multiplyByRate(amount: string, rate: string): string {
  const [amountInt, amountFrac = ''] = amount.split('.');
  const amountFrac2 = (amountFrac + '00').slice(0, 2);
  const [rateInt, rateFrac = ''] = rate.split('.');
  const rateFrac4 = (rateFrac + '0000').slice(0, 4);

  const scaled =
    BigInt(amountInt + amountFrac2) * BigInt(rateInt + rateFrac4);
  // مقیاس: مبلغ ×10^2 و نرخ ×10^4 ⇒ حاصل ×10^6؛ برای رسیدن به سنت (×10^2)
  // باید بر 10^4 تقسیم کنیم.
  const base = scaled / 10_000n;
  const remainder = scaled % 10_000n;
  const rounded = remainder >= 5_000n ? base + 1n : base;
  const whole = rounded / 100n;
  const rem = rounded % 100n;
  return `${whole}.${rem.toString().padStart(2, '0')}`;
}
