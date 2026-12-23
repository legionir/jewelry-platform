/**
 * Billing context — پورت‌های repository و سرویس‌های پایه.
 *
 * لایه application فقط به این interfaceها وابسته است؛ پیاده‌سازی واقعی
 * (in-memory برای تست، Kysely برای production) در infrastructure قرار دارد.
 */

import type { Plan } from '../domain/plan.js';
import type { Subscription, SubscriptionStatus } from '../domain/subscription.js';
import type { Invoice } from '../domain/invoice.js';
import type { Payment } from '../domain/payment.js';

/** repository پلن‌ها. */
export interface PlanRepository {
  findById(id: string): Promise<Plan | null>;
  findByCode(code: string): Promise<Plan | null>;
  list(): Promise<Plan[]>;
  create(plan: Plan): Promise<Plan>;
  update(plan: Plan): Promise<Plan>;
  /** پلن‌هایی که قیمت زمان‌بندی‌شده‌شان به اعتبار رسیده است (اعمال در دور تمدید). */
  listWithDuePriceChange(now: Date): Promise<Plan[]>;
}

/** repository اشتراک‌ها. */
export interface SubscriptionRepository {
  findById(id: string): Promise<Subscription | null>;
  findByOrganization(organizationId: string): Promise<Subscription | null>;
  create(subscription: Subscription): Promise<Subscription>;
  update(subscription: Subscription): Promise<Subscription>;
  /**
   * اشتراک‌هایی که در زمان `now` نیاز به ارزیابی چرخه حیات دارند
   * (trial منقضی، دوره active گذشته، یا مهلت past_due/grace تمام‌شده).
   */
  listDueForLifecycle(now: Date, limit: number): Promise<Subscription[]>;
  /**
   * اشتراک‌هایی که در بازهٔ [now, now + withinDays] به یادآوری/تمدید نیاز دارند:
   * trial نزدیک پایان یا active نزدیک پایان دوره جاری.
   */
  listDueForRenewal(now: Date, withinDays: number, limit: number): Promise<Subscription[]>;
  /** اشتراک‌های دارای وضعیت‌های مشخص (گزارش درآمد پلتفرم). */
  listByStatuses(statuses: readonly SubscriptionStatus[], limit: number): Promise<Subscription[]>;
}

/** تولید شناسه یکتا (تزریق‌شده تا تست‌ها قابل پیش‌بینی باشند). */
export interface IdGenerator {
  generate(): string;
}

/** ساعت سیستم (تزریق‌شده تا تست‌ها زمان‌محور باشند). */
export interface Clock {
  now(): Date;
}

/** درگاه پرداخت — قرارداد adapter واقعی. */
export interface PaymentGateway {
  createPaymentIntent(invoice: {
    id: string;
    number: string;
    amountRial: number;
  }): Promise<{ gatewayRef: string; redirectUrl?: string }>;
  verifyPayment(gatewayRef: string): Promise<{
    succeeded: boolean;
    paymentId: string;
    amountRial: number;
  }>;
  refund(paymentId: string): Promise<void>;
}

/** repository فاکتور‌ها. */
export interface InvoiceRepository {
  findById(id: string): Promise<Invoice | null>;
  findByNumber(number: string): Promise<Invoice | null>;
  findByOrganization(organizationId: string): Promise<Invoice[]>;
  findBySubscription(subscriptionId: string): Promise<Invoice[]>;
  create(invoice: Invoice): Promise<Invoice>;
  update(invoice: Invoice): Promise<Invoice>;
  /**
   * شماره ترتیبی بعدی فاکتور (اختیاری). پیاده‌سازی پایگاه‌داده از sequence
   * سراسری استفاده می‌کند تا شماره فاکتور در چندسازمانی/هم‌زمان یکتا بماند.
   */
  nextSequence?(): Promise<number>;
  /**
   * فاکتورهای یک بازه برای گزارش درآمد پلتفرم: فاکتورهای paid با paidAt در
   * بازه، یا issued/overdue (معوق) بدون توجه به بازه.
   */
  listForRevenueReport(from: Date, to: Date): Promise<Invoice[]>;
}

/** repository پرداخت‌ها. */
export interface PaymentRepository {
  findById(id: string): Promise<Payment | null>;
  findByInvoice(invoiceId: string): Promise<Payment[]>;
  findByGatewayRef(gatewayRef: string): Promise<Payment | null>;
  create(payment: Payment): Promise<Payment>;
  update(payment: Payment): Promise<Payment>;
  /**
   * پرداخت‌های ناموفق برای تلاش مجدد (قدیمی‌ترین اول). عمداً بین‌سازمانی است و
   * فقط توسط use case ops با کلید پلتفرم صدا زده می‌شود؛ پیاده‌سازی Kysely آن را
   * داخل withPlatformScope اجرا می‌کند.
   */
  listFailed(limit: number): Promise<Payment[]>;
}

/** پیاده‌سازی پیش‌فرض ساعت و شناسه برای production. */
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };
