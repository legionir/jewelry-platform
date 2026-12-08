/**
 * Outbox context — routeهای Fastify (خارجه/داخله).
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} که error handler سراسری انجام می‌دهد.
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 *
 * احراز هویت: شناسه کاربر جاری از هدر `x-user-id` خوانده می‌شود (در فاز P3.10
 * با auth guard واقعی جایگزین می‌شود).
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { publishOutbox } from '../application/publish-outbox.js';
import { receiveInbox } from '../application/receive-inbox.js';
import type {
  Clock,
  IdGenerator,
  InboxRepository,
  OutboxRepository,
} from '../application/ports.js';

/** schema بدنه POST /outbox-messages (با envelope). */
const publishBodySchema = z.object({
  organization_id: z.string().uuid().optional().nullable(),
  topic: z.string().min(1),
  event_type: z.string().min(1),
  schema_version: z.number().int().min(1).default(1),
  payload: z.unknown().default({}),
  occurred_at: z.string().datetime().optional().nullable(),
  actor_id: z.string().uuid().optional().nullable(),
  correlation_id: z.string().min(1).optional().nullable(),
  causation_id: z.string().min(1).optional().nullable(),
  aggregate_version: z.number().int().min(0).optional().nullable(),
  available_at: z.string().datetime().optional().nullable(),
});

/** schema بدنه POST /inbox-messages (dedup با message_id). */
const receiveBodySchema = z.object({
  message_id: z.string().min(1),
  topic: z.string().min(1),
  payload: z.unknown().default({}),
});

/** schema پارامترهای جست‌وجو لیست پیام‌های خارج. */
const outboxListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

/** schema پارامترهای جست‌وجو لیست پیام‌های داخل. */
const inboxListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

/** وابستگی‌های routeهای خارجه/داخله. */
export interface OutboxRoutesDeps {
  outboxRepository: OutboxRepository;
  inboxRepository: InboxRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ثبت Routeهای زمینه خارجه/داخله. */
export function registerOutboxRoutes(
  app: FastifyInstance,
  deps: OutboxRoutesDeps,
): void {
  app.get('/outbox-messages', async (request, reply) => {
    const query = outboxListQuerySchema.parse(request.query);
    const { items, total } = await deps.outboxRepository.listPending({
      limit: query.limit,
      offset: query.offset,
    });
    return reply.send({ items, total, limit: query.limit, offset: query.offset });
  });

  app.post('/outbox-messages', async (request, reply) => {
    const body = publishBodySchema.parse(request.body);
    const result = await publishOutbox(
      {
        outboxRepository: deps.outboxRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId: body.organization_id ?? null,
        topic: body.topic,
        eventType: body.event_type,
        schemaVersion: body.schema_version ?? 1,
        payload: body.payload,
        occurredAt: body.occurred_at ? new Date(body.occurred_at) : undefined,
        actorId: body.actor_id ?? null,
        correlationId: body.correlation_id ?? null,
        causationId: body.causation_id ?? null,
        aggregateVersion: body.aggregate_version ?? null,
        availableAt: body.available_at ? new Date(body.available_at) : undefined,
      },
    );
    return reply.status(201).send(result);
  });

  app.post('/inbox-messages', async (request, reply) => {
    const body = receiveBodySchema.parse(request.body);
    const result = await receiveInbox(
      {
        inboxRepository: deps.inboxRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        messageId: body.message_id,
        topic: body.topic,
        payload: body.payload,
      },
    );
    return reply.status(result.duplicate ? 200 : 201).send({
      id: result.id,
      duplicate: result.duplicate,
      created_at: result.createdAt.toISOString(),
    });
  });

  app.get('/inbox-messages', async (request, reply) => {
    const query = inboxListQuerySchema.parse(request.query);
    const { items, total } = await deps.inboxRepository.listUnprocessed({
      limit: query.limit,
      offset: query.offset,
    });
    return reply.send({ items, total, limit: query.limit, offset: query.offset });
  });
}
