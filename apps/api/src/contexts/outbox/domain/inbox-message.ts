/**
 * Outbox context — entity پیام داخل (inbox message).
 *
 * یک پیام داخل از یک topic مشخص است و پس از پردازش، markProcessed صدا می‌شود.
 * message_id یکتا است تا پیام‌های تکراری شناسایی شوند.
 * توابع این فایل side-effect ندارند؛ ذخیره‌سازی با repository انجام می‌شود.
 */

/** entity پیام داخل. */
export interface InboxMessage {
  readonly id: string;
  readonly messageId: string;
  readonly topic: string;
  readonly payload: unknown;
  readonly processedAt: Date | null;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت پیام داخل جدید. */
export interface CreateInboxMessageInput {
  id: string;
  messageId: string;
  topic: string;
  payload: unknown;
  createdAt?: Date;
}

/** ساخت پیام داخل جدید (بدون side-effect). */
export function createInboxMessage(input: CreateInboxMessageInput): InboxMessage {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    messageId: input.messageId,
    topic: input.topic,
    payload: input.payload,
    processedAt: null,
    createdAt: now,
  };
}

/** علامت‌گذاری پیام به‌عنوان پردازش‌شده (idempotent). */
export function markProcessed(
  message: InboxMessage,
  now: Date = new Date(),
): InboxMessage {
  if (message.processedAt !== null) return message;
  return { ...message, processedAt: now };
}
