/**
 * Billing context — درگاه پرداخت Fake برای dev/test.
 *
 * این پیاده‌سازی قرارداد PaymentGateway را رعایت می‌کند و در تست‌ها و محیط
 * توسعه استفاده می‌شود. هیچ secret واقعی ندارد و هیچ تماس شبکه‌ای انجام نمی‌دهد.
 *
 * - createPaymentIntent: gatewayRef تصادفی تولید می‌کند.
 * - verifyPayment: بر اساس تنظیمات (همیشه موفق یا شبیه‌سازی شکست) نتیجه می‌دهد.
 * - refund: بدون side-effect (no-op) — برای تست کافی است.
 */

import { randomUUID } from 'node:crypto';
import type { PaymentGateway } from '../application/ports.js';

/** تنظیمات درگاه Fake. */
export interface FakePaymentGatewayOptions {
  /** اگر true باشد، verifyPayment همیشه شکست برمی‌گرداند. */
  alwaysFail?: boolean;
  /** اگر true باشد، createPaymentIntent خطا می‌دهد (شبیه‌سازی قطعی درگاه). */
  failOnIntent?: boolean;
  /** آدرس بازگشت پیش‌فرض (اختیاری). */
  redirectBaseUrl?: string;
}

/** رکورد داخلی درگاه برای نگاشت gatewayRef → مبلغ/شناسه. */
interface FakeIntentRecord {
  gatewayRef: string;
  invoiceId: string;
  amountRial: number;
}

/** درگاه پرداخت Fake در حافظه. */
export class FakePaymentGateway implements PaymentGateway {
  private readonly intents = new Map<string, FakeIntentRecord>();
  private readonly refunded = new Set<string>();
  private alwaysFail: boolean;
  private failOnIntent: boolean;
  private readonly redirectBaseUrl: string | undefined;

  constructor(options: FakePaymentGatewayOptions = {}) {
    this.alwaysFail = options.alwaysFail ?? false;
    this.failOnIntent = options.failOnIntent ?? false;
    this.redirectBaseUrl = options.redirectBaseUrl;
  }

  /** تغییر رفتار درگاه در زمان اجرا (برای تست سناریوهای مختلف). */
  setAlwaysFail(value: boolean): void {
    this.alwaysFail = value;
  }

  /** تغییر رفتار createPaymentIntent در زمان اجرا. */
  setFailOnIntent(value: boolean): void {
    this.failOnIntent = value;
  }

  async createPaymentIntent(invoice: {
    id: string;
    number: string;
    amountRial: number;
  }): Promise<{ gatewayRef: string; redirectUrl?: string }> {
    if (this.failOnIntent) {
      throw new Error('درگاه پرداخت Fake در حال حاضر در دسترس نیست.');
    }

    const gatewayRef = `fake_${randomUUID()}`;
    this.intents.set(gatewayRef, {
      gatewayRef,
      invoiceId: invoice.id,
      amountRial: invoice.amountRial,
    });

    const redirectUrl = this.redirectBaseUrl
      ? `${this.redirectBaseUrl}?gatewayRef=${gatewayRef}`
      : undefined;

    return {
      gatewayRef,
      ...(redirectUrl !== undefined ? { redirectUrl } : {}),
    };
  }

  async verifyPayment(gatewayRef: string): Promise<{
    succeeded: boolean;
    paymentId: string;
    amountRial: number;
  }> {
    const record = this.intents.get(gatewayRef);
    if (!record) {
      return {
        succeeded: false,
        paymentId: '',
        amountRial: 0,
      };
    }

    if (this.alwaysFail) {
      return {
        succeeded: false,
        paymentId: `pay_${randomUUID()}`,
        amountRial: record.amountRial,
      };
    }

    return {
      succeeded: true,
      paymentId: `pay_${randomUUID()}`,
      amountRial: record.amountRial,
    };
  }

  async refund(paymentId: string): Promise<void> {
    this.refunded.add(paymentId);
  }
}
