/**
 * سیم‌کشی وابستگی‌های تحویل اعلان (مخزن + provider) برای routeها و workerها.
 *
 * - اگر `NOTIFICATION_WEBHOOK_URL` تنظیم باشد: `HttpNotificationProvider` واقعی
 *   (POST JSON به سرویس push/ایمیل/SMS) با کلید اختیاری و تایم‌اوت.
 * - در غیر این صورت: `FakeNotificationProvider` (فقط dev/test؛ پیام در حافظه).
 */

import type { JipDb } from '@jip/database';
import { KyselyNotificationRepository } from '../contexts/notifications/infrastructure/kysely.repositories.js';
import { InMemoryNotificationRepository } from '../contexts/notifications/infrastructure/in-memory.repositories.js';
import { FakeNotificationProvider } from '../contexts/notifications/infrastructure/fake-notification-provider.js';
import { HttpNotificationProvider } from '../contexts/notifications/infrastructure/http-notification-provider.js';
import type { NotificationProvider } from '../contexts/notifications/application/ports.js';

export interface NotificationDeliveryDeps {
  notificationRepository: KyselyNotificationRepository | InMemoryNotificationRepository;
  provider: NotificationProvider;
}

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? undefined : trimmed;
}

/** ساخت وابستگی‌های تحویل اعلان بر اساس وجود پایگاه‌داده و env. */
export function buildNotificationDeliveryDeps(
  db: JipDb | undefined,
  env: Record<string, string | undefined> = process.env,
): NotificationDeliveryDeps {
  const url = nonEmpty(env['NOTIFICATION_WEBHOOK_URL']);
  const apiKey = nonEmpty(env['NOTIFICATION_API_KEY']);
  const parsedTimeout = Number(env['NOTIFICATION_TIMEOUT_MS'] ?? 5000);
  const provider: NotificationProvider =
    url !== undefined
      ? new HttpNotificationProvider({
          url,
          ...(apiKey !== undefined ? { apiKey } : {}),
          timeoutMs: parsedTimeout,
        })
      : new FakeNotificationProvider();
  return {
    notificationRepository:
      db !== undefined ? new KyselyNotificationRepository(db) : new InMemoryNotificationRepository(),
    provider,
  };
}
