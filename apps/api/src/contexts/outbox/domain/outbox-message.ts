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

/**
 * entity پیام خارج.
 *
 * نگاشت envelope استاندارد:
 * - eventId همان id است؛
 * - tenantId همان organizationId است (null یعنی سطح پلتفرم).
 */
export interface OutboxMessage {
  readonly id: string;
  readonly organizationId: string | null;
  readonly topic: string;
  readonly eventType: string;
  readonly schemaVersion: number;
  readonly payload: unknown;
  readonly occurredAt: Date;
  readonly actorId: string | null;
  readonly correlationId: string | null;
  readonly causationId: string | null;
  readonly aggregateVersion: number | null;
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
  eventType: string;
  schemaVersion?: number | undefined;
  payload: unknown;
  occurredAt?: Date | undefined;
  actorId?: string | null | undefined;
  correlationId?: string | null | undefined;
  causationId?: string | null | undefined;
  aggregateVersion?: number | null | undefined;
  availableAt?: Date | undefined;
  createdAt?: Date | undefined;
}

/** ساخت پیام خارج جدید با وضعیت pending (بدون side-effect). */
export function createOutboxMessage(input: CreateOutboxMessageInput): OutboxMessage {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId: input.organizationId ?? null,
    topic: input.topic,
    eventType: input.eventType,
    schemaVersion: input.schemaVersion ?? 1,
    payload: input.payload,
    occurredAt: input.occurredAt ?? now,
    actorId: input.actorId ?? null,
    correlationId: input.correlationId ?? null,
    causationId: input.causationId ?? null,
    aggregateVersion: input.aggregateVersion ?? null,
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

/** علامت‌گذاری پیام به‌عنوان ناموفق نهایی (idempotent). */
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

/** پایه و سقف تأخیر backoff به میلی‌ثانیه. */
export const RETRY_BASE_DELAY_MS = 30_000;
export const RETRY_MAX_DELAY_MS = 3_600_000;

/**
 * تأخیر نمایی retry: base * 2^attempt با سقف. خالص و قطعی (بدون jitter) تا در
 * تست‌ها قابل‌پیش‌بینی باشد؛ jitter را لایه فراخواننده اضافه می‌کند.
 */
export function computeBackoffDelayMs(
  attempt: number,
  baseMs: number = RETRY_BASE_DELAY_MS,
  maxMs: number = RETRY_MAX_DELAY_MS,
): number {
  const safeAttempt = Math.max(0, Math.trunc(attempt));
  const delay = baseMs * 2 ** safeAttempt;
  return Math.min(Math.max(delay, baseMs), maxMs);
}

/**
 * زمان‌بندی تلاش مجدد: pending می‌ماند، attempts یکی زیاد و availableAt به
 * now + backoff منتقل می‌شود تا پیام سمی حلقه شلوغ نسازد.
 */
export function scheduleRetry(
  message: OutboxMessage,
  availableAt: Date,
): OutboxMessage {
  if (message.status !== OutboxStatus.Pending) return message;
  return {
    ...message,
    attempts: message.attempts + 1,
    availableAt,
  };
}
