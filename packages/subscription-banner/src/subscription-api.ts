/**
 * @jip/subscription-banner — کلاینت fetch برای وضعیت اشتراک، فاکتورها و شروع پرداخت.
 *
 * مسیرها همان مسیرهای واقعی API هستند (بدون prefix):
 *   GET  /organizations/:organizationId/subscription
 *   GET  /invoices?organizationId=...
 *   POST /invoices/:id/pay
 */

import type { PayableInvoice, SubscriptionSnapshot } from './subscription-notice';

/** تنظیمات فراخوانی API (baseUrl مثل http://localhost:3000). */
export interface SubscriptionApiConfig {
  baseUrl: string;
  headers: Record<string, string>;
  /** تزریق fetch برای تست؛ پیش‌فرض fetch سراسری. */
  fetchImpl?: typeof fetch;
}

/** خطای پاسخ غیر ۲xx با کد ماشین‌خوان (مثل SUBSCRIPTION_INACTIVE). */
export class SubscriptionApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null, message: string) {
    super(message);
    this.name = 'SubscriptionApiError';
    this.status = status;
    this.code = code;
  }
}

/** شکل پاسخ فاکتور (تنها فیلدهای لازم برای UI تمدید). */
export interface InvoiceSummary extends PayableInvoice {
  issuedAt: string | null;
  paidAt: string | null;
}

/** خروجی شروع پرداخت (آینه‌ی InitiatePaymentOutput در API). */
export interface InitiatePaymentResult {
  gatewayRef: string;
  paymentId: string;
  redirectUrl?: string;
  idempotent?: boolean;
}

interface ApiErrorBody {
  message?: unknown;
  error?: { message?: unknown; code?: unknown };
}

async function toApiError(res: Response): Promise<SubscriptionApiError> {
  let body: ApiErrorBody = {};
  try {
    body = (await res.json()) as ApiErrorBody;
  } catch {
    body = {};
  }
  const nested = body.error;
  const message =
    typeof body.message === 'string'
      ? body.message
      : nested !== undefined && typeof nested.message === 'string'
        ? nested.message
        : 'HTTP ' + res.status;
  const code = nested !== undefined && typeof nested.code === 'string' ? nested.code : null;
  return new SubscriptionApiError(res.status, code, message);
}

async function request<T>(
  config: SubscriptionApiConfig,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const doFetch = config.fetchImpl ?? fetch;
  const init: RequestInit = { method, headers: config.headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await doFetch(config.baseUrl + path, init);
  if (!res.ok) {
    throw await toApiError(res);
  }
  return (await res.json()) as T;
}

/** خواندن اشتراک سازمان؛ null اگر سازمان هنوز اشتراکی ندارد. */
export function fetchSubscription(
  config: SubscriptionApiConfig,
  organizationId: string,
): Promise<SubscriptionSnapshot | null> {
  return request<SubscriptionSnapshot | null>(
    config,
    'GET',
    '/organizations/' + encodeURIComponent(organizationId) + '/subscription',
  );
}

/** فهرست فاکتورهای سازمان (برای انتخاب فاکتور قابل پرداخت در جریان تمدید). */
export async function fetchInvoices(
  config: SubscriptionApiConfig,
  organizationId: string,
): Promise<InvoiceSummary[]> {
  const res = await request<InvoiceSummary[] | { items?: InvoiceSummary[] }>(
    config,
    'GET',
    '/invoices?organizationId=' + encodeURIComponent(organizationId),
  );
  return Array.isArray(res) ? res : (res.items ?? []);
}

/** شروع پرداخت فاکتور در درگاه (idempotent در سمت سرور). */
export function startInvoicePayment(
  config: SubscriptionApiConfig,
  invoiceId: string,
): Promise<InitiatePaymentResult> {
  return request<InitiatePaymentResult>(
    config,
    'POST',
    '/invoices/' + encodeURIComponent(invoiceId) + '/pay',
  );
}

/** آیا redirectUrl درگاه امن (http/https) است؟ */
export function isSafeRedirect(url: string | undefined): url is string {
  if (url === undefined) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
