/**
 * تست‌های HttpNotificationProvider: ارسال واقعی اعلان به webhook بیرونی.
 */
import { describe, expect, it } from 'vitest';
import { HttpNotificationProvider } from './infrastructure/http-notification-provider.js';
import { buildNotificationDeliveryDeps } from '../../routes/notification-delivery-deps.js';
import { FakeNotificationProvider } from './infrastructure/fake-notification-provider.js';

const message = {
  notificationId: 'n-1',
  organizationId: 'org-1',
  userId: null,
  channel: 'push' as const,
  title: 'عنوان',
  body: 'متن',
  data: { k: 'v' },
};

function fakeFetch(status: number, recorded: Array<{ url: string; init: RequestInit }> = []) {
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    recorded.push({ url: String(url), init: init ?? {} });
    return new Response('{}', { status });
  }) as unknown as typeof fetch;
  return { fn, recorded };
}

describe('HttpNotificationProvider', () => {
  it('پیام را به‌صورت JSON با هدر content-type و کلید به webhook می‌فرستد', async () => {
    const { fn, recorded } = fakeFetch(200);
    const provider = new HttpNotificationProvider({
      url: 'https://hooks.example.test/notify',
      apiKey: 'secret-key',
      fetchImpl: fn,
      now: () => new Date('2026-06-01T00:00:00Z'),
    });
    await provider.send(message);
    expect(recorded).toHaveLength(1);
    const { url, init } = recorded[0]!;
    expect(url).toBe('https://hooks.example.test/notify');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['content-type']).toBe('application/json');
    expect((init.headers as Record<string, string>)['authorization']).toBe('Bearer secret-key');
    const body = JSON.parse(String(init.body));
    expect(body.notificationId).toBe('n-1');
    expect(body.sentAt).toBe('2026-06-01T00:00:00.000Z');
  });

  it('پاسخ غیر 2xx خطا می‌دهد تا لایهٔ بالاتر retry کند', async () => {
    const { fn, recorded } = fakeFetch(503);
    const provider = new HttpNotificationProvider({
      url: 'https://hooks.example.test/notify',
      fetchImpl: fn,
    });
    await expect(provider.send(message)).rejects.toThrow('503');
    expect((recorded[0]!.init.headers as Record<string, string>)['authorization']).toBeUndefined();
  });

  it('آدرس نامعتبر در سازنده رد می‌شود', () => {
    expect(() => new HttpNotificationProvider({ url: 'ftp://bad' })).toThrow('NOTIFICATION_WEBHOOK_URL');
  });

  it('buildNotificationDeliveryDeps با env خالی Fake و با NOTIFICATION_WEBHOOK_URL واقعی می‌سازد', () => {
    expect(buildNotificationDeliveryDeps(undefined, {}).provider).toBeInstanceOf(FakeNotificationProvider);
    const deps = buildNotificationDeliveryDeps(undefined, {
      NOTIFICATION_WEBHOOK_URL: 'https://hooks.example.test/notify',
      NOTIFICATION_API_KEY: 'k',
    });
    expect(deps.provider).toBeInstanceOf(HttpNotificationProvider);
  });
});
