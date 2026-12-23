/**
 * Notifications — provider HTTP واقعی برای تحویل بیرونی اعلان‌ها (webhook).
 *
 * هر `OutgoingNotification` را به‌صورت JSON به `NOTIFICATION_WEBHOOK_URL` می‌فرستد
 * (پل به سرویس push/ایمیل/SMS). پاسخ غیر 2xx یعنی خطا تا لایهٔ بالاتر
 * (outbox/retry) تصمیم بگیرد. تایم‌اوت با AbortSignal.timeout اعمال می‌شود.
 */

import type {
  NotificationChannel,
  NotificationProvider,
  OutgoingNotification,
} from '../application/ports.js';

export interface HttpNotificationProviderOptions {
  readonly url: string;
  readonly apiKey?: string | undefined;
  readonly timeoutMs?: number | undefined;
  readonly channels?: readonly NotificationChannel[] | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
  readonly now?: (() => Date) | undefined;
}

const DEFAULT_TIMEOUT_MS = 5000;

export class HttpNotificationProvider implements NotificationProvider {
  readonly channels: readonly NotificationChannel[];
  private readonly url: string;
  private readonly apiKey: string | undefined;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => Date;

  constructor(options: HttpNotificationProviderOptions) {
    if (!/^https?:\/\//.test(options.url)) {
      throw new Error('NOTIFICATION_WEBHOOK_URL باید با http:// یا https:// شروع شود.');
    }
    this.url = options.url;
    this.apiKey = options.apiKey !== undefined && options.apiKey !== '' ? options.apiKey : undefined;
    this.timeoutMs =
      options.timeoutMs !== undefined && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
        ? options.timeoutMs
        : DEFAULT_TIMEOUT_MS;
    this.channels = options.channels ?? ['push', 'email', 'sms'];
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? (() => new Date());
  }

  async send(message: OutgoingNotification): Promise<void> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.apiKey !== undefined) headers['authorization'] = `Bearer ${this.apiKey}`;
    const response = await this.fetchImpl(this.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...message, sentAt: this.now().toISOString() }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`notification webhook responded ${response.status}`);
    }
  }
}
