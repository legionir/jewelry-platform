/**
 * سیم‌کشی وابستگی‌های تحویل اعلان (مخزن + provider) برای routeها.
 *
 * provider فعلی FakeNotificationProvider است: اعلان در جدول notifications
 * ذخیره و در صف provider ثبت می‌شود؛ ارسال بیرونی (push/SMS/email) پس از اتصال
 * provider واقعی فعال می‌شود.
 */

import type { JipDb } from '@jip/database';
import { KyselyNotificationRepository } from '../contexts/notifications/infrastructure/kysely.repositories.js';
import { InMemoryNotificationRepository } from '../contexts/notifications/infrastructure/in-memory.repositories.js';
import { FakeNotificationProvider } from '../contexts/notifications/infrastructure/fake-notification-provider.js';

export interface NotificationDeliveryDeps {
  notificationRepository: KyselyNotificationRepository | InMemoryNotificationRepository;
  provider: FakeNotificationProvider;
}

/** ساخت وابستگی‌های تحویل اعلان بر اساس وجود پایگاه‌داده. */
export function buildNotificationDeliveryDeps(db: JipDb | undefined): NotificationDeliveryDeps {
  return {
    notificationRepository:
      db !== undefined ? new KyselyNotificationRepository(db) : new InMemoryNotificationRepository(),
    provider: new FakeNotificationProvider(),
  };
}
