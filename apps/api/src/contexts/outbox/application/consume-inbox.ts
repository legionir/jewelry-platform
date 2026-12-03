/**
 * Outbox context — use case «مصرف پیام‌های داخل».
 *
 * پیام‌های داخل غیرپردازش شده را می‌خواند و markProcessed را صدا می‌زند.
 */

import { markProcessed } from '../domain/inbox-message.js';
import type {
  Clock,
  InboxRepository,
} from './ports.js';

/** وابستگی‌های use case مصرف پیام‌های داخل. */
export interface ConsumeInboxDeps {
  inboxRepository: InboxRepository;
  clock: Clock;
}

/** خروجی use case. */
export interface ConsumeInboxOutput {
  processed: number;
}

/** اجرای use case مصرف پیام‌های داخل. */
export async function consumeInbox(
  deps: ConsumeInboxDeps,
): Promise<ConsumeInboxOutput> {
  const { items } = await deps.inboxRepository.listUnprocessed({
    limit: 100,
    offset: 0,
  });

  const now = deps.clock.now();
  for (const message of items) {
    await deps.inboxRepository.update(markProcessed(message, now));
  }

  return {
    processed: items.length,
  };
}
