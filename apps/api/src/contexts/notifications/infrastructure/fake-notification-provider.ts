/**
 * Notifications context — provider جعلی برای dev/test.
 *
 * ارسال‌ها در حافظه نگه داشته می‌شوند و (در صورت وجود logger) لاگ می‌شوند.
 * هیچ وابستگی خارجی (Firebase/شرکت پیامک) در این نسخه وجود ندارد.
 */

import type {
  NotificationChannel,
  NotificationProvider,
  OutgoingNotification,
} from '../application/ports.js';

/** گزینه‌های ساخت provider. */
export interface FakeNotificationProviderOptions {
  /** کانال‌های پشتیبانی‌شده؛ پیش‌فرض هر سه کانال. */
  readonly channels?: readonly NotificationChannel[];
  /** logger اختیاری (مثلاً request.log). */
  readonly logger?: Pick<Console, 'info' | 'debug'>;
  /** در صورت true، ارسال با خطا مواجه می‌شود (برای تست retry). */
  readonly failWith?: Error;
}

/** FakeNotificationProvider — نگه‌داری پیام‌ها در حافظه. */
export class FakeNotificationProvider implements NotificationProvider {
  readonly channels: readonly NotificationChannel[];
  /** پیام‌های ارسال‌شده (به ترتیب). */
  readonly sent: OutgoingNotification[] = [];

  private readonly logger: FakeNotificationProviderOptions['logger'];
  private readonly failWith: Error | undefined;

  constructor(options: FakeNotificationProviderOptions = {}) {
    this.channels = options.channels ?? ['push', 'email', 'sms'];
    this.logger = options.logger;
    this.failWith = options.failWith;
  }

  async send(message: OutgoingNotification): Promise<void> {
    if (this.failWith !== undefined) {
      throw this.failWith;
    }
    this.sent.push(message);
    this.logger?.info(
      { notificationId: message.notificationId, channel: message.channel },
      'fake notification sent',
    );
  }

  /** پیام‌های ارسال‌شده برای یک کانال. */
  filterByChannel(channel: NotificationChannel): OutgoingNotification[] {
    return this.sent.filter((message) => message.channel === channel);
  }

  /** فقط تست: پاک‌کردن تاریخچه. */
  reset(): void {
    this.sent.length = 0;
  }
}