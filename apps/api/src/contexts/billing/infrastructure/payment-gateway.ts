/**
 * Billing context — انتخاب درگاه پرداخت بر اساس محیط.
 *
 *   PAYMENT_PROVIDER=fake            → FakePaymentGateway (dev/test)
 *   PAYMENT_PROVIDER=zarinpal|idpay  → HttpPaymentGateway (POST به PAYMENT_PROVIDER_BASE_URL)
 *
 * در production استفاده از fake ممنوع است و boot با خطای واضح متوقف می‌شود.
 */

import type { PaymentGateway } from '../application/ports.js';
import { PaymentGatewayUnavailableError } from '../domain/errors.js';
import { FakePaymentGateway } from './fake-payment-gateway.js';

/** تنظیمات درگاه HTTP. */
export interface HttpPaymentGatewayOptions {
  readonly provider: string;
  readonly baseUrl: string;
  readonly apiKey?: string;
  readonly timeoutMs?: number;
}

/**
 * درگاه پرداخت HTTP: سه فراخوانی REST ساده.
 *   POST {baseUrl}/payment-intents  → { gatewayRef, redirectUrl? }
 *   POST {baseUrl}/payment-verify   → { succeeded, paymentId, amountRial }
 *   POST {baseUrl}/payment-refund   → 2xx
 */
export class HttpPaymentGateway implements PaymentGateway {
  constructor(private readonly options: HttpPaymentGatewayOptions) {}

  private async post(path: string, body: Record<string, unknown>): Promise<unknown> {
    const controller = new AbortController();
    const timeoutMs = this.options.timeoutMs ?? 5000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (this.options.apiKey !== undefined && this.options.apiKey.length > 0) {
        headers['Authorization'] = 'Bearer ' + this.options.apiKey;
      }
      const res = await fetch(this.options.baseUrl.replace(/\/$/, '') + path, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new PaymentGatewayUnavailableError(
          this.options.provider,
          `HTTP ${res.status}`,
        );
      }
      return (await res.json()) as unknown;
    } catch (error) {
      if (error instanceof PaymentGatewayUnavailableError) {
        throw error;
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw new PaymentGatewayUnavailableError(
          this.options.provider,
          `timeout after ${timeoutMs}ms`,
        );
      }
      throw new PaymentGatewayUnavailableError(
        this.options.provider,
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async createPaymentIntent(invoice: {
    id: string;
    number: string;
    amountRial: number;
  }): Promise<{ gatewayRef: string; redirectUrl?: string }> {
    const result = (await this.post('/payment-intents', {
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amountRial: invoice.amountRial,
    })) as { gatewayRef?: string; redirectUrl?: string };
    if (typeof result.gatewayRef !== 'string' || result.gatewayRef.length === 0) {
      throw new PaymentGatewayUnavailableError(
        this.options.provider,
        'پاسخ نامعتبر: gatewayRef',
      );
    }
    return {
      gatewayRef: result.gatewayRef,
      ...(typeof result.redirectUrl === 'string' ? { redirectUrl: result.redirectUrl } : {}),
    };
  }

  async verifyPayment(gatewayRef: string): Promise<{
    succeeded: boolean;
    paymentId: string;
    amountRial: number;
  }> {
    const result = (await this.post('/payment-verify', { gatewayRef })) as {
      succeeded?: boolean;
      paymentId?: string;
      amountRial?: number;
    };
    if (
      typeof result.succeeded !== 'boolean' ||
      typeof result.paymentId !== 'string' ||
      typeof result.amountRial !== 'number' ||
      Number.isFinite(result.amountRial) === false
    ) {
      throw new PaymentGatewayUnavailableError(
        this.options.provider,
        'پاسخ نامعتبر: verify',
      );
    }
    return {
      succeeded: result.succeeded,
      paymentId: result.paymentId,
      amountRial: result.amountRial,
    };
  }

  async refund(paymentId: string): Promise<void> {
    await this.post('/payment-refund', { paymentId });
  }
}

/** ورودی factory (زیرمجموعه‌ای از process.env). */
export interface PaymentGatewayEnv {
  readonly nodeEnv?: string | undefined;
  readonly paymentProvider?: string | undefined;
  readonly paymentBaseUrl?: string | undefined;
  readonly paymentApiKey?: string | undefined;
  readonly paymentTimeoutMs?: number | undefined;
}

/**
 * ساخت درگاه پرداخت بر اساس محیط.
 * @throws در production اگر provider=fake باشد یا baseUrl خالی باشد.
 */
export function createPaymentGateway(env: PaymentGatewayEnv = {}): PaymentGateway {
  const provider = (env.paymentProvider ?? 'fake').trim().toLowerCase();
  const isProduction = env.nodeEnv === 'production';

  if (provider === 'fake') {
    if (isProduction) {
      throw new Error(
        'PAYMENT_PROVIDER=fake در محیط production مجاز نیست. یک درگاه واقعی (zarinpal|idpay) تنظیم کنید.',
      );
    }
    return new FakePaymentGateway();
  }

  if (provider === 'zarinpal' || provider === 'idpay') {
    const baseUrl = env.paymentBaseUrl?.trim();
    if (baseUrl === undefined || baseUrl.length === 0) {
      throw new Error(`PAYMENT_PROVIDER_BASE_URL برای درگاه ${provider} الزامی است.`);
    }
    return new HttpPaymentGateway({
      provider,
      baseUrl,
      ...(env.paymentApiKey !== undefined ? { apiKey: env.paymentApiKey } : {}),
      ...(env.paymentTimeoutMs !== undefined ? { timeoutMs: env.paymentTimeoutMs } : {}),
    });
  }

  throw new Error(`PAYMENT_PROVIDER ناشناخته است: ${provider} (مجاز: fake|zarinpal|idpay)`);
}
