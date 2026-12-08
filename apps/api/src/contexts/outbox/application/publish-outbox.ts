/**
 * Outbox context — use case «انتشار پیام خارج».
 *
 * یک outbox message با وضعیت pending می‌سازد تا در مرحله بعد توسط
 * process-outbox ارسال شود.
 */

import { createOutboxMessage } from '../domain/outbox-message.js';
import type {
  Clock,
  IdGenerator,
  OutboxRepository,
} from './ports.js';

/** وابستگی‌های use case انتشار پیام خارج. */
export interface PublishOutboxDeps {
  outboxRepository: OutboxRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case. */
export interface PublishOutboxInput {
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
}

/** خروجی use case. */
export interface PublishOutboxOutput {
  messageId: string;
  status: 'pending';
  createdAt: Date;
}

/** اجرای use case انتشار پیام خارج. */
export async function publishOutbox(
  deps: PublishOutboxDeps,
  input: PublishOutboxInput,
): Promise<PublishOutboxOutput> {
  const now = deps.clock.now();
  const message = createOutboxMessage({
    id: deps.idGenerator.generate(),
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
    availableAt: input.availableAt ?? now,
    createdAt: now,
  });

  await deps.outboxRepository.create(message);

  return {
    messageId: message.id,
    status: 'pending',
    createdAt: message.createdAt,
  };
}
