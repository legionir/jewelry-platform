/**
 * Compliance context — factory انتخاب adapter از روی متغیرهای محیطی.
 *
 * هر ارائه‌دهنده دو حالت دارد: fake (stub درون‌حافظه‌ای برای dev/test) و
 * واقعی (HTTP). حالت واقعی فقط با baseUrl صریح فعال می‌شود؛ بدون آن خطای
 * پیکربندی می‌دهد (fail-fast به‌جای رفتار ضمنی).
 *
 *   SMS_PROVIDER=fake|smsir|kavenegar
 *   PAYMENT_PROVIDER=fake|zarinpal|idpay
 *   TAX_ADAPTER=fake|real
 *   RATE_FEED=fake|real
 *   *_BASE_URL / *_API_KEY / *_TIMEOUT_MS
 */

import type {
  PaymentPort,
  RatePort,
  SmsPort,
  TaxPort,
} from '../application/ports.js';
import { AdapterConfigurationError } from '../domain/errors.js';
import {
  InMemoryPaymentAdapter,
  InMemoryRateAdapter,
  InMemorySmsAdapter,
  InMemoryTaxAdapter,
} from './adapters.js';
import type { HttpAdapterOptions } from './http-adapters.js';
import {
  HttpPaymentAdapter,
  HttpRateAdapter,
  HttpSmsAdapter,
  HttpTaxAdapter,
} from './http-adapters.js';

/** ورودی factory (زیرمجموعه خوانده‌شده از process.env). */
export interface ComplianceAdapterEnv {
  readonly smsProvider?: string | undefined;
  readonly smsBaseUrl?: string | undefined;
  readonly smsApiKey?: string | undefined;
  readonly smsTimeoutMs?: number | undefined;
  readonly paymentProvider?: string | undefined;
  readonly paymentBaseUrl?: string | undefined;
  readonly paymentApiKey?: string | undefined;
  readonly paymentTimeoutMs?: number | undefined;
  readonly taxAdapter?: string | undefined;
  readonly taxBaseUrl?: string | undefined;
  readonly taxApiKey?: string | undefined;
  readonly taxTimeoutMs?: number | undefined;
  readonly rateFeed?: string | undefined;
  readonly rateBaseUrl?: string | undefined;
  readonly rateApiKey?: string | undefined;
  readonly rateTimeoutMs?: number | undefined;
}

/** خروجی factory: هر چهار پورت compliance. */
export interface ComplianceAdapters {
  readonly smsPort: SmsPort;
  readonly paymentPort: PaymentPort;
  readonly taxPort: TaxPort;
  readonly ratePort: RatePort;
}

function httpOptions(
  provider: string,
  baseUrl: string | undefined,
  apiKey: string | undefined,
  timeoutMs: number | undefined,
): HttpAdapterOptions {
  if (baseUrl === undefined) {
    throw new AdapterConfigurationError(provider, 'base URL تعیین نشده است.');
  }
  if (baseUrl.trim().length === 0) {
    throw new AdapterConfigurationError(provider, 'base URL خالی است.');
  }
  let options: HttpAdapterOptions = { provider, baseUrl: baseUrl.trim() };
  if (apiKey !== undefined) {
    if (apiKey.length > 0) {
      options = { ...options, apiKey };
    }
  }
  if (timeoutMs !== undefined) {
    options = { ...options, timeoutMs };
  }
  return options;
}

function invalidProvider(kind: string, value: string): AdapterConfigurationError {
  return new AdapterConfigurationError(kind, 'ارائه‌دهنده ناشناخته: ' + value);
}

function resolveSms(env: ComplianceAdapterEnv): SmsPort {
  const provider = (env.smsProvider ?? 'fake').trim().toLowerCase();
  if (provider === 'fake') {
    return new InMemorySmsAdapter();
  }
  if (provider === 'smsir' || provider === 'kavenegar') {
    return new HttpSmsAdapter(
      httpOptions('sms:' + provider, env.smsBaseUrl, env.smsApiKey, env.smsTimeoutMs),
    );
  }
  throw invalidProvider('sms', provider);
}

function resolvePayment(env: ComplianceAdapterEnv): PaymentPort {
  const provider = (env.paymentProvider ?? 'fake').trim().toLowerCase();
  if (provider === 'fake') {
    return new InMemoryPaymentAdapter();
  }
  if (provider === 'zarinpal' || provider === 'idpay') {
    return new HttpPaymentAdapter(
      httpOptions('payment:' + provider, env.paymentBaseUrl, env.paymentApiKey, env.paymentTimeoutMs),
    );
  }
  throw invalidProvider('payment', provider);
}

function resolveTax(env: ComplianceAdapterEnv): TaxPort {
  const provider = (env.taxAdapter ?? 'fake').trim().toLowerCase();
  if (provider === 'fake') {
    return new InMemoryTaxAdapter();
  }
  if (provider === 'real') {
    return new HttpTaxAdapter(
      httpOptions('tax:real', env.taxBaseUrl, env.taxApiKey, env.taxTimeoutMs),
    );
  }
  throw invalidProvider('tax', provider);
}

function resolveRate(env: ComplianceAdapterEnv): RatePort {
  const provider = (env.rateFeed ?? 'fake').trim().toLowerCase();
  if (provider === 'fake') {
    return new InMemoryRateAdapter();
  }
  if (provider === 'real') {
    return new HttpRateAdapter(
      httpOptions('rate:real', env.rateBaseUrl, env.rateApiKey, env.rateTimeoutMs),
    );
  }
  throw invalidProvider('rate', provider);
}

/** انتخاب هر چهار adapter از روی env (پیش‌فرض همه fake). */
export function resolveComplianceAdapters(env: ComplianceAdapterEnv): ComplianceAdapters {
  return {
    smsPort: resolveSms(env),
    paymentPort: resolvePayment(env),
    taxPort: resolveTax(env),
    ratePort: resolveRate(env),
  };
}

function readTimeout(value: string | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value.trim().length === 0) {
    return undefined;
  }
  const parsed = Number(value);
  if (Number.isFinite(parsed) === false) {
    return undefined;
  }
  return Math.floor(parsed);
}

function readNonEmpty(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value.trim().length === 0) {
    return undefined;
  }
  return value.trim();
}

/** خواندن env از process.env برای wiring سرور. */
export function complianceAdaptersFromProcessEnv(env: NodeJS.ProcessEnv): ComplianceAdapters {
  return resolveComplianceAdapters({
    smsProvider: env['SMS_PROVIDER'],
    smsBaseUrl: readNonEmpty(env['SMS_PROVIDER_BASE_URL']),
    smsApiKey: readNonEmpty(env['SMS_PROVIDER_API_KEY']),
    smsTimeoutMs: readTimeout(env['SMS_PROVIDER_TIMEOUT_MS']),
    paymentProvider: env['PAYMENT_PROVIDER'],
    paymentBaseUrl: readNonEmpty(env['PAYMENT_PROVIDER_BASE_URL']),
    paymentApiKey: readNonEmpty(env['PAYMENT_PROVIDER_API_KEY']),
    paymentTimeoutMs: readTimeout(env['PAYMENT_PROVIDER_TIMEOUT_MS']),
    taxAdapter: env['TAX_ADAPTER'],
    taxBaseUrl: readNonEmpty(env['TAX_ADAPTER_BASE_URL']),
    taxApiKey: readNonEmpty(env['TAX_ADAPTER_API_KEY']),
    taxTimeoutMs: readTimeout(env['TAX_ADAPTER_TIMEOUT_MS']),
    rateFeed: env['RATE_FEED'],
    rateBaseUrl: readNonEmpty(env['RATE_FEED_BASE_URL']),
    rateApiKey: readNonEmpty(env['RATE_FEED_API_KEY']),
    rateTimeoutMs: readTimeout(env['RATE_FEED_TIMEOUT_MS']),
  });
}