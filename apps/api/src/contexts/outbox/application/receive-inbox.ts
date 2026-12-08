/**
 * Outbox context — use case «دریافت پیام داخل» با dedup.
 *
 * اگر messageId قبلا ثبت شده باشد، رکورد موجود برگردانده می‌شود و هیچ ردیف
 * تازه‌ای ساخته نمی‌شود (تحویل دوباره بی‌اثر). در غیر این صورت پیام جدید با
 * وضعیت unprocessed ساخته می‌شود.
 */

import { createInboxMessage } from '../domain/inbox-message.js';
import type {
  Clock,
  IdGenerator,
  InboxRepository,
} from './ports.js';

/** وابستگی‌های use case دریافت پیام داخل. */
export interface ReceiveInboxDeps {
  inboxRepository: InboxRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case. */
export interface ReceiveInboxInput {
  messageId: string;
  topic: string;
  payload: unknown;
  createdAt?: Date | undefined;
}

/** خروجی use case. */
export interface ReceiveInboxOutput {
  id: string;
  duplicate: boolean;
  createdAt: Date;
}

/** اجرای use case دریافت پیام داخل. */
export async function receiveInbox(
  deps: ReceiveInboxDeps,
  input: ReceiveInboxInput,
): Promise<ReceiveInboxOutput> {
  const existing = await deps.inboxRepository.findByMessageId(input.messageId);
  if (existing !== null) {
    return {
      id: existing.id,
      duplicate: true,
      createdAt: existing.createdAt,
    };
  }

  const now = deps.clock.now();
  const message = createInboxMessage({
    id: deps.idGenerator.generate(),
    messageId: input.messageId,
    topic: input.topic,
    payload: input.payload,
    createdAt: input.createdAt ?? now,
  });
  await deps.inboxRepository.create(message);

  return {
    id: message.id,
    duplicate: false,
    createdAt: message.createdAt,
  };
}
