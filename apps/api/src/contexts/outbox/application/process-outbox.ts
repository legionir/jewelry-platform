/**
 * Outbox context — use case «پردازش پیام‌های خارج».
 *
 * پیام‌های خارج با وضعیت pending و available_at <= now را می‌خواند و ارسال
 * می‌کند. خطا یعنی زمان‌بندی مجدد با backoff نمایی (تا سقف تلاش) و فقط بعد از
 * اتمام تلاش‌ها، failed نهایی. به مصرف‌کننده کل پیام (با envelope) داده می‌شود.
 */

import {
  computeBackoffDelayMs,
  markFailed,
  markSent,
  scheduleRetry,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS,
  type OutboxMessage,
} from '../domain/outbox-message.js';
import type {
  Clock,
  OutboxRepository,
} from './ports.js';

/** وابستگی‌های use case پردازش پیام‌های خارج. */
export interface ProcessOutboxDeps {
  outboxRepository: OutboxRepository;
  clock: Clock;
  /** ارسال پیام کامل (با envelope) به topic؛ در فاز بعد با message bus واقعی جایگزین می‌شود. */
  sendMessage: (message: OutboxMessage) => Promise<void>;
  /** بیشترین تلاش ارسال قبل از failed نهایی (پیش‌فرض ۵). */
  maxAttempts?: number | undefined;
  /** پایه backoff به میلی‌ثانیه (پیش‌فرض ۳۰ ثانیه). */
  baseRetryDelayMs?: number | undefined;
  /** سقف backoff به میلی‌ثانیه (پیش‌فرض ۱ ساعت). */
  maxRetryDelayMs?: number | undefined;
}

/** خروجی use case. */
export interface ProcessOutboxOutput {
  processed: number;
  sent: number;
  failed: number;
  retried: number;
}

/** اجرای use case پردازش پیام‌های خارج. */
export async function processOutbox(
  deps: ProcessOutboxDeps,
): Promise<ProcessOutboxOutput> {
  const now = deps.clock.now();
  const maxAttempts = deps.maxAttempts ?? 5;
  const baseMs = deps.baseRetryDelayMs ?? RETRY_BASE_DELAY_MS;
  const maxMs = deps.maxRetryDelayMs ?? RETRY_MAX_DELAY_MS;
  const { items } = await deps.outboxRepository.listPending({
    limit: 100,
    offset: 0,
  });

  let sent = 0;
  let failed = 0;
  let retried = 0;

  for (const message of items) {
    // فقط پیام‌هایی که زمان ارسال رسیده است.
    if (message.availableAt.getTime() > now.getTime()) continue;

    try {
      await deps.sendMessage(message);
      await deps.outboxRepository.update(markSent(message, now));
      sent++;
    } catch {
      if (message.attempts + 1 >= maxAttempts) {
        await deps.outboxRepository.update(markFailed(message, now));
        failed++;
      } else {
        const delay = computeBackoffDelayMs(message.attempts, baseMs, maxMs);
        const next = new Date(now.getTime() + delay);
        await deps.outboxRepository.update(scheduleRetry(message, next));
        retried++;
      }
    }
  }

  return {
    processed: sent + failed,
    sent,
    failed,
    retried,
  };
}
