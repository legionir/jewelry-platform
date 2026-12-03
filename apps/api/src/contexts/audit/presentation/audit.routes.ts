/**
 * Audit context — routeهای Fastify (حسابرسی).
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
import { recordAudit } from '../application/record-audit.js';
import type {
  AuditRepository,
  Clock,
  IdGenerator,
} from '../application/ports.js';

/** schema پارامترهای جست‌وجو لیست رویدادهای حسابرسی. */
const auditListQuerySchema = z.object({
  organization_id: z.string().uuid().optional(),
  action: z.string().min(1).optional(),
  entity_type: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

/** schema بدنه POST /audit-events. */
const auditCreateBodySchema = z.object({
  organization_id: z.string().uuid().optional().nullable(),
  actor_user_id: z.string().uuid().optional().nullable(),
  action: z.string().min(1),
  entity_type: z.string().min(1),
  entity_id: z.string().min(1).optional().nullable(),
  payload: z.record(z.unknown()).default({}),
});

/** وابستگی‌های routeهای حسابرسی. */
export interface AuditRoutesDeps {
  auditRepository: AuditRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ثبت Routeهای زمینه حسابرسی. */
export function registerAuditRoutes(
  app: FastifyInstance,
  deps: AuditRoutesDeps,
): void {
  app.get('/audit-events', async (request, reply) => {
    const query = auditListQuerySchema.parse(request.query);

    const { items, total } = await deps.auditRepository.listByOrganization(
      query.organization_id ?? '',
      {
        ...(query.action !== undefined ? { action: query.action } : {}),
        ...(query.entity_type !== undefined ? { entityType: query.entity_type } : {}),
        limit: query.limit,
        offset: query.offset,
      },
    );

    return reply.send({
      items,
      total,
      limit: query.limit,
      offset: query.offset,
    });
  });

  app.post('/audit-events', async (request, reply) => {
    const body = auditCreateBodySchema.parse(request.body);

    const result = await recordAudit(
      {
        auditRepository: deps.auditRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId: body.organization_id ?? null,
        actorUserId: body.actor_user_id ?? null,
        action: body.action as Parameters<typeof recordAudit>[1]['action'],
        entityType: body.entity_type,
        entityId: body.entity_id ?? null,
        payload: body.payload,
      },
    );

    return reply.status(201).send(result);
  });
}
