/**
 * Notifications context — پورت‌های خروجی (interfaceهایی که application به آن‌ها
 * وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { Notification } from '../domain/notification.js';
import type { NotificationTemplate } from '../domain/notification-template.js';

/** معیارهای فیلتر فهرست اعلان‌ها. */
export interface NotificationListFilter {
  /** فقط خوانده‌نشده‌ها. */
  readonly unreadOnly?: boolean;
  /** فقط اعلان‌های این کاربر؛ null یعنی فقط broadcast سازمانی. */
  readonly userId?: string | null;
  readonly limit?: number;
  readonly offset?: number;
}

/** صفحه‌بندی نتیجهٔ فهرست. */
export interface NotificationPage {
  readonly items: Notification[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

/** پورت دسترسی به اعلان‌ها. */
export interface NotificationRepository {
  create(notification: Notification): Promise<Notification>;
  findById(organizationId: string, id: string): Promise<Notification | null>;
  /** ذخیرهٔ اعلان (برای markRead). */
  save(notification: Notification): Promise<Notification>;
  saveMany(notifications: readonly Notification[]): Promise<Notification[]>;
  list(
    organizationId: string,
    filter?: NotificationListFilter,
  ): Promise<NotificationPage>;
  /** شمارش خوانده‌نشده‌های یک سازمان (و کاربر در صورت تعیین). */
  countUnread(organizationId: string, userId?: string | null): Promise<number>;
}

/** کانال ارسال اعلان. */
export type NotificationChannel = 'push' | 'email' | 'sms';

/** پیام ارسالی به provider. */
export interface OutgoingNotification {
  readonly notificationId: string;
  readonly organizationId: string;
  readonly userId: string | null;
  readonly channel: NotificationChannel;
  readonly title: string;
  readonly body: string;
  readonly data: Record<string, unknown>;
}

/**
 * پورت ارسال واقعی اعلان (push/email/SMS).
 *
 * پیاده‌سازی production به سرویس بیرونی وصل می‌شود؛ در dev/test از
 * FakeNotificationProvider استفاده می‌شود.
 */
export interface NotificationProvider {
  /** کانال‌هایی که این provider پشتیبانی می‌کند. */
  readonly channels: readonly NotificationChannel[];
  send(message: OutgoingNotification): Promise<void>;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}

/** تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پیاده‌سازی پیش‌فرض زمان واقعی. */
export const systemClock: Clock = { now: () => new Date() };

/** پیاده‌سازی پیش‌فرض تولید شناسه با crypto.randomUUID. */
export const uuidGenerator: IdGenerator = {
  generate: () => crypto.randomUUID(),
};

/** قالب‌های قابل تزریق به use case ارسال. */
export type TemplateRegistry = Readonly<Record<string, NotificationTemplate>>;