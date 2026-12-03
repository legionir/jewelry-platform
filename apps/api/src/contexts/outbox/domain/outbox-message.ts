/**
 * Outbox context — entity پیام خارج (outbox message).
 *
 * یک پیام خارج برای ارسال به یک topic مشخص است و چرخه حیات:
 * pending → sent/failed. توابع این فایل side-effect ندارند؛ ذخیره‌سازی با
 * repository انجام می‌شود.
 */

/** وضعیت پیام خارج. */
export const OutboxStatus = {
  Pending: 'pending',
  Sent: 'sent',
  Failed: 'failed',
} as const;

export type OutboxStatus = (typeof OutboxStatus)[keyof typeof OutboxStatus];

/** entity پیام خارج. */
export interface OutboxMessage {
  readonly id: string;
  readonly organizationId: string | null;
  readonly topic: string;
  readonly payload: unknown;
  readonly status: OutboxStatus;
  readonly attempts: number;
  readonly availableAt: Date;
  readonly processedAt: Date | null;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت پیام خارج جدید. */
export interface CreateOutboxMessageInput {
  id: string;
  organizationId?: string | null;
  topic: string;
  payload: unknown;
  availableAt?: Date;
  createdAt?: Date;
}

/** ساخت پیام خارج جدید با وضعیت pending (بدون side-effect). */
export function createOutboxMessage(input: CreateOutboxMessageInput): OutboxMessage {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId: input.organizationId ?? null,
    topic: input.topic,
    payload: input.payload,
    status: OutboxStatus.Pending,
    attempts: 0,
    availableAt: input.availableAt ?? now,
    processedAt: null,
    createdAt: now,
  };
}

/** علامت‌گذاری پیام به‌عنوان ارسال‌شده (idempotent). */
export function markSent(message: OutboxMessage, now: Date = new Date()): OutboxMessage {
  if (message.status === OutboxStatus.Sent) return message;
  return { ...message, status: OutboxStatus.Sent, processedAt: now };
}

/** علامت‌گذاری پیام به‌عنوان ناموفق (idempotد). */
export function markFailed(
  message: OutboxMessage,
  now: Date = new Date(),
): OutboxMessage {
  if (message.status === OutboxStatus.Failed) return message;
  return {
    ...message,
    status: OutboxStatus.Failed,
    attempts: message.attempts + 1,
    processedAt: now,
  };
}
