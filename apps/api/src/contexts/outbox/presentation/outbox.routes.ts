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
import type {
  Clock,
  IdGenerator,
  InboxRepository,
  OutboxRepository,
} from '../application/ports.js';

/** schema بدنه POST /outbox-messages. */
const publishBodySchema = z.object({
  organization_id: z.string().uuid().optional().nullable(),
  topic: z.string().min(1),
  payload: z.record(z.unknown()).default({}),
  available_at: z.string().datetime().optional().nullable(),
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
        payload: body.payload,
        availableAt: body.available_at ? new Date(body.available_at) : undefined,
      },
    );
    return reply.status(201).send(result);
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
