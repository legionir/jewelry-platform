/**
 * Compliance context — adapterهای HTTP واقعی ارائه‌دهندگان.
 *
 * هر adapter همان پورت application را پیاده می‌کند و به‌جای stub، به endpoint
 * واقعی ارائه‌دهنده POST می‌کند. baseUrl/apiKey/timeout از adapter-factory
 * (متغیرهای محیطی) می‌آید. timeout با AbortController اعمال می‌شود و هر شکست
 * شبکه/timeout/پاسخ نامعتبر به AdapterInvocationError (502) نگاشت می‌شود تا
 * error handler سراسری همان envelope استاندارد را برگرداند.
 */

import type {
  PaymentChargeResult,
  PaymentPort,
  RatePort,
  RateQuoteResult,
  SmsPort,
  SmsSendResult,
  TaxPort,
  TaxQuoteResult,
} from '../application/ports.js';
import {
  AdapterInvocationError,
  InvalidRateValueError,
  InvalidSmsRecipientError,
  PaymentAmountOutOfBoundsError,
} from '../domain/errors.js';

/** تنظیمات مشترک adapterهای HTTP. */
export interface HttpAdapterOptions {
  readonly provider: string;
  readonly baseUrl: string;
  readonly apiKey?: string | undefined;
  readonly timeoutMs?: number | undefined;
}

export const DEFAULT_ADAPTER_TIMEOUT_MS = 5000;

function timeoutOf(options: HttpAdapterOptions): number {
  if (options.timeoutMs === undefined) {
    return DEFAULT_ADAPTER_TIMEOUT_MS;
  }
  if (Number.isFinite(options.timeoutMs) && options.timeoutMs > 0) {
    return Math.floor(options.timeoutMs);
  }
  return DEFAULT_ADAPTER_TIMEOUT_MS;
}

function joinUrl(baseUrl: string, path: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  return base + path;
}

/** POST JSON با timeout؛ خطاها به AdapterInvocationError نگاشت می‌شوند. */
async function postJson(
  provider: string,
  url: string,
  body: Record<string, unknown>,
  options: HttpAdapterOptions,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutOf(options));
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.apiKey !== undefined) {
      headers['Authorization'] = 'Bearer ' + options.apiKey;
    }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new AdapterInvocationError(provider, 'HTTP ' + res.status);
    }
    return (await res.json()) as unknown;
  } catch (error) {
    if (error instanceof AdapterInvocationError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AdapterInvocationError(provider, 'timeout');
    }
    throw new AdapterInvocationError(
      provider,
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    clearTimeout(timer);
  }
}

/** GET سلامت با timeout؛ برای probe ارائه‌دهنده در platform-admin. */
export async function probeHttpProvider(
  provider: string,
  options: HttpAdapterOptions,
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutOf(options));
  try {
    const res = await fetch(joinUrl(options.baseUrl, '/health'), {
      signal: controller.signal,
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return { ok: false, latencyMs, message: provider + ' health HTTP ' + res.status };
    }
    return { ok: true, latencyMs, message: provider + ' reachable' };
  } catch (error) {
    const latencyMs = Date.now() - started;
    const reason =
      error instanceof Error && error.name === 'AbortError'
        ? 'timeout'
        : error instanceof Error
          ? error.message
          : String(error);
    return { ok: false, latencyMs, message: provider + ' unreachable: ' + reason };
  } finally {
    clearTimeout(timer);
  }
}

function asRecord(value: unknown, provider: string): Record<string, unknown> {
  if (value !== null && typeof value === 'object' && Array.isArray(value) === false) {
    return value as Record<string, unknown>;
  }
  throw new AdapterInvocationError(provider, 'پاسخ نامعتبر ارائه‌دهنده');
}

/** adapter HTTP پیامک (smsir/kavengear و هر ارائه‌دهنده سازگار). */
export class HttpSmsAdapter implements SmsPort {
  constructor(private readonly options: HttpAdapterOptions) {}

  async send(input: { readonly to: string; readonly text: string }): Promise<SmsSendResult> {
    if (/^09\d{9}$/.test(input.to) === false) {
      throw new InvalidSmsRecipientError(input.to);
    }
    const body = await postJson(
      this.options.provider,
      joinUrl(this.options.baseUrl, '/send'),
      { to: input.to, text: input.text },
      this.options,
    );
    const record = asRecord(body, this.options.provider);
    if (record['accepted'] !== true) {
      return { accepted: false, providerMessageId: null };
    }
    const id = record['providerMessageId'];
    return { accepted: true, providerMessageId: typeof id === 'string' ? id : null };
  }

  async probe(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    return probeHttpProvider(this.options.provider, this.options);
  }
}

/** adapter HTTP درگاه پرداخت (zarinpal/idpay و هر درگاه سازگار). */
export class HttpPaymentAdapter implements PaymentPort {
  constructor(private readonly options: HttpAdapterOptions) {}

  async charge(input: {
    readonly amount: string;
    readonly currency: string;
    readonly reference: string;
  }): Promise<PaymentChargeResult> {
    if (/^\d+(\.\d{1,2})?$/.test(input.amount) === false) {
      throw new PaymentAmountOutOfBoundsError(input.amount);
    }
    const body = await postJson(
      this.options.provider,
      joinUrl(this.options.baseUrl, '/charge'),
      { amount: input.amount, currency: input.currency, reference: input.reference },
      this.options,
    );
    const record = asRecord(body, this.options.provider);
    if (record['accepted'] !== true) {
      return { accepted: false, transactionId: null };
    }
    const id = record['transactionId'];
    return { accepted: true, transactionId: typeof id === 'string' ? id : null };
  }

  async probe(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    return probeHttpProvider(this.options.provider, this.options);
  }
}

/** adapter HTTP سرویس مالیات. */
export class HttpTaxAdapter implements TaxPort {
  constructor(private readonly options: HttpAdapterOptions) {}

  async quote(input: {
    readonly organizationId: string;
    readonly taxableAmount: string;
  }): Promise<TaxQuoteResult> {
    const body = await postJson(
      this.options.provider,
      joinUrl(this.options.baseUrl, '/quote'),
      { organizationId: input.organizationId, taxableAmount: input.taxableAmount },
      this.options,
    );
    const record = asRecord(body, this.options.provider);
    const taxAmount = record['taxAmount'];
    const rate = record['rate'];
    if (typeof taxAmount !== 'string' || typeof rate !== 'string') {
      throw new AdapterInvocationError(this.options.provider, 'پاسخ نامعتبر مالیات');
    }
    return { taxAmount, rate };
  }

  async probe(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    return probeHttpProvider(this.options.provider, this.options);
  }
}

/** adapter HTTP استعلام نرخ طلا/ارز. */
export class HttpRateAdapter implements RatePort {
  constructor(private readonly options: HttpAdapterOptions) {}

  async quote(input: { readonly currency: string }): Promise<RateQuoteResult> {
    const body = await postJson(
      this.options.provider,
      joinUrl(this.options.baseUrl, '/quote'),
      { currency: input.currency },
      this.options,
    );
    const record = asRecord(body, this.options.provider);
    const rate = record['rate'];
    if (typeof rate !== 'string' || /^\d+(\.\d{1,4})?$/.test(rate) === false) {
      throw new InvalidRateValueError(typeof rate === 'string' ? rate : 'نامعتبر');
    }
    return { rate, currency: input.currency, fetchedAt: new Date() };
  }

  async probe(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    return probeHttpProvider(this.options.provider, this.options);
  }
}