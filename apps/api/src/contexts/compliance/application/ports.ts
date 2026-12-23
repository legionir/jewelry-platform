/**
 * Compliance context — پورت‌های خروجی (interfaceهایی که application به آن‌ها
 * وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { RulebookVersion } from '../domain/rulebook.js';
import type { Invoice } from '../domain/invoice.js';

/** پورت تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}

/** پورت دسترسی به نسخه‌های rulebook. */
export interface RulebookRepository {
  create(version: RulebookVersion): Promise<RulebookVersion>;
  update(version: RulebookVersion): Promise<RulebookVersion>;
  findById(id: string, organizationId?: string): Promise<RulebookVersion | null>;
  listByOrganization(organizationId: string): Promise<RulebookVersion[]>;
}

/** پورت دسترسی به صورتحساب‌ها. */
export interface InvoiceRepository {
  create(invoice: Invoice): Promise<Invoice>;
  update(invoice: Invoice): Promise<Invoice>;
  findById(id: string, organizationId?: string): Promise<Invoice | null>;
  findByNumber(organizationId: string, invoiceNumber: string): Promise<Invoice | null>;
  listByOrganization(organizationId: string): Promise<Invoice[]>;
}

// ---- adapterهای یکپارچه‌سازی (SMS/payment/tax/rate) ------------------------

/** نتیجه ارسال پیام SMS. */
export interface SmsSendResult {
  readonly accepted: boolean;
  readonly providerMessageId: string | null;
}

/** پورت سرویس پیامک. */
export interface SmsPort {
  send(input: { readonly to: string; readonly text: string }): Promise<SmsSendResult>;
}

/** نتیجه پرداخت. */
export interface PaymentChargeResult {
  readonly accepted: boolean;
  readonly transactionId: string | null;
}

/** پورت درگاه پرداخت. */
export interface PaymentPort {
  charge(input: {
    readonly amount: string;
    readonly currency: string;
    readonly reference: string;
  }): Promise<PaymentChargeResult>;
}

/** نتیجه محاسبه مالیات. */
export interface TaxQuoteResult {
  readonly taxAmount: string;
  readonly rate: string;
}

/** پورت سرویس مالیات. */
export interface TaxPort {
  quote(input: {
    readonly organizationId: string;
    readonly taxableAmount: string;
  }): Promise<TaxQuoteResult>;
}

/** نتیجه استعلام نرخ. */
export interface RateQuoteResult {
  readonly rate: string;
  readonly currency: string;
  readonly fetchedAt: Date;
}

/** پورت استعلام نرخ طلا/ارز. */
export interface RatePort {
  quote(input: { readonly currency: string }): Promise<RateQuoteResult>;
}
