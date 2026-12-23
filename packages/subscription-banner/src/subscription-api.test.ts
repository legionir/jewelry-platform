import { describe, expect, it } from 'vitest';
import {
  fetchInvoices,
  fetchSubscription,
  isSafeRedirect,
  startInvoicePayment,
  SubscriptionApiError,
  type SubscriptionApiConfig,
} from './subscription-api';

function stubFetch(status: number, body: unknown): { cfg: SubscriptionApiConfig; calls: string[] } {
  const calls: string[] = [];
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push(String(init?.method ?? 'GET') + ' ' + String(url));
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
  return { cfg: { baseUrl: 'http://api.test', headers: { Authorization: 'Bearer t' }, fetchImpl }, calls };
}

describe('subscription-api', () => {
  it('fetchSubscription مسیر سازمان را کدگذاری و پاسخ را برمی‌گرداند', async () => {
    const { cfg, calls } = stubFetch(200, { id: 's1', status: 'trial' });
    const sub = await fetchSubscription(cfg, 'org/1');
    expect(sub).toEqual({ id: 's1', status: 'trial' });
    expect(calls).toEqual(['GET http://api.test/organizations/org%2F1/subscription']);
  });

  it('fetchInvoices هم آرایه خام و هم {items} را می‌پذیرد', async () => {
    const raw = stubFetch(200, [{ id: 'inv1', number: 'INV-1', amountRial: 10, status: 'issued', dueAt: null }]);
    expect((await fetchInvoices(raw.cfg, 'org-1')).map((i) => i.id)).toEqual(['inv1']);

    const wrapped = stubFetch(200, { items: [{ id: 'inv2', number: 'INV-2', amountRial: 10, status: 'overdue', dueAt: null }] });
    expect((await fetchInvoices(wrapped.cfg, 'org-1')).map((i) => i.id)).toEqual(['inv2']);
  });

  it('خطای 403 کد SUBSCRIPTION_INACTIVE را استخراج می‌کند', async () => {
    const { cfg } = stubFetch(403, {
      error: { code: 'SUBSCRIPTION_INACTIVE', message: 'اشتراک سازمان فعال نیست.' },
    });
    await expect(startInvoicePayment(cfg, 'inv-1')).rejects.toMatchObject({
      name: 'SubscriptionApiError',
      status: 403,
      code: 'SUBSCRIPTION_INACTIVE',
      message: 'اشتراک سازمان فعال نیست.',
    });
    const err = await startInvoicePayment(cfg, 'inv-1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SubscriptionApiError);
  });

  it('پاسخ غیر JSON با پیام HTTP وضعیت خطا می‌دهد', async () => {
    const fetchImpl = (async () => new Response('boom', { status: 502 })) as unknown as typeof fetch;
    const err = await fetchSubscription({ baseUrl: 'http://api.test', headers: {}, fetchImpl }, 'org-1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SubscriptionApiError);
    expect((err as SubscriptionApiError).status).toBe(502);
    expect((err as SubscriptionApiError).code).toBeNull();
  });

  it('isSafeRedirect فقط http/https را می‌پذیرد', () => {
    expect(isSafeRedirect('https://pay.example/start')).toBe(true);
    expect(isSafeRedirect('http://localhost:3000/pay')).toBe(true);
    expect(isSafeRedirect('javascript:alert(1)')).toBe(false);
    expect(isSafeRedirect('bank://pay')).toBe(false);
    expect(isSafeRedirect(undefined)).toBe(false);
  });
});
