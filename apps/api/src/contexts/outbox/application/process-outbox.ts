/**
 * Outbox context — use case «پردازش پیام‌های خارج».
 *
 * پیام‌های خارج با وضعیت pending و available_at <= now را می‌خواند، ارسال
 * می‌کند (placeholder) و سپس markSent/markFailed را صدا می‌زند.
 */

import { markSent, markFailed } from '../domain/outbox-message.js';
import type {
  Clock,
  OutboxRepository,
} from './ports.js';

/** وابستگی‌های use case پردازش پیام‌های خارج. */
export interface ProcessOutboxDeps {
  outboxRepository: OutboxRepository;
  clock: Clock;
  /** ارسال پیام به topic (placeholder — در فاز بعد با message bus واقعی جایگزین می‌شود). */
  sendMessage: (topic: string, payload: unknown) => Promise<void>;
}

/** خروجی use case. */
export interface ProcessOutboxOutput {
  processed: number;
  sent: number;
  failed: number;
}

/** اجرای use case پردازش پیام‌های خارج. */
export async function processOutbox(
  deps: ProcessOutboxDeps,
): Promise<ProcessOutboxOutput> {
  const now = deps.clock.now();
  const { items } = await deps.outboxRepository.listPending({
    limit: 100,
    offset: 0,
  });

  let sent = 0;
  let failed = 0;

  for (const message of items) {
    // فقط پیام‌هایی که زمان ارسال رسیده است.
    if (message.availableAt.getTime() > now.getTime()) continue;

    try {
      await deps.sendMessage(message.topic, message.payload);
      await deps.outboxRepository.update(markSent(message, now));
      sent++;
    } catch {
      await deps.outboxRepository.update(markFailed(message, now));
      failed++;
    }
  }

  return {
    processed: sent + failed,
    sent,
    failed,
  };
}
