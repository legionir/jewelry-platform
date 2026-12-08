/**
 * Ops context — routeهای Fastify برای hardening/observability.
 *
 * شامل: health، metrics، structured logs و DR/backup (snapshot/restore).
 * الگوی مشابه سایر contextها: route نازک، اعتبارسنجی zod، نگاشت خطا به
 * پاسخ استاندارد {error:{code,message}} که error handler سراسری انجام می‌دهد.
 *
 * احراز هویت: سازمان از هدر `x-organization-id` (برای snapshot/DR).
 * snapshotهای سراسری (بدون سازمان) برای عملیات DR سطح سیستم است.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  writeLogUseCase,
  listRecentLogsUseCase,
  ALLOWED_LOG_LEVELS,
} from '../application/logs.js';
import {
  createSnapshotUseCase,
  listSnapshotsUseCase,
  getSnapshotUseCase,
  restoreSnapshotUseCase,
} from '../application/backup.js';
import type { MetricsRegistry } from '../domain/metrics.js';
import type {
  LogRepository,
  SnapshotRepository,
  SnapshotSource,
} from '../application/ports.js';
/** وابستگی‌های routeهای ops. */
export interface OpsRoutesDeps {
  readonly metricsRegistry: MetricsRegistry;
  readonly logRepository: LogRepository;
  readonly snapshotRepository: SnapshotRepository;
  readonly sources: readonly SnapshotSource[];
  readonly startedAt: Date;
  readonly idGenerator: () => string;
  readonly clock: () => Date;
}

/** schema بدنه POST /ops/logs. */
const writeLogBodySchema = z.object({
  level: z.enum(['debug', 'info', 'warn', 'error']),
  message: z.string().min(1).max(2000),
  request_id: z.string().min(1).max(128).optional().nullable(),
  correlation_id: z.string().min(1).max(128).optional().nullable(),
  organization_id: z.string().min(1).max(128).optional().nullable(),
  context: z.record(z.unknown()).optional(),
});

/** schema query GET /ops/logs. */
const listLogsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(50),
  level: z.string().min(1).max(10).optional(),
});

/** schema بدنه POST /ops/snapshots. */
const createSnapshotBodySchema = z.object({
  organization_id: z.string().min(1).max(128).optional().nullable(),
  description: z.string().min(1).max(500),
});

/** استخراج organizationId از هدر (اختیاری برای snapshot سراسری). */
function optionalOrganizationId(headers: Record<string, unknown>): string | null {
  const raw = headers['x-organization-id'];
  if (typeof raw !== 'string' || raw.trim().length === 0) return null;
  return raw.trim();
}

/** ثبت routeهای ops روی app. */
export function registerOpsRoutes(app: FastifyInstance, deps: OpsRoutesDeps): void {
  // ---- health ---------------------------------------------------------------

  app.get('/ops/health', async (_request, reply) => {
    return reply.status(200).send({
      status: 'ok',
      uptime_seconds: Math.floor((Date.now() - deps.startedAt.getTime()) / 1000),
      timestamp: new Date().toISOString(),
    });
  });

  // ---- metrics --------------------------------------------------------------

  app.get('/ops/metrics', async (_request, reply) => {
    const snapshot = deps.metricsRegistry.snapshot();
    return reply.status(200).send({
      timestamp: snapshot.timestamp,
      uptime_seconds: snapshot.uptimeSeconds,
      sample_count: snapshot.sampleCount,
      samples: snapshot.samples.map((sample) => ({
        name: sample.name,
        labels: sample.labels,
        value: sample.value,
      })),
    });
  });

  // ---- logs (structured) ----------------------------------------------------

  app.post('/ops/logs', async (request, reply) => {
    const body = writeLogBodySchema.parse(request.body);
    const result = await writeLogUseCase(
      { logRepository: deps.logRepository },
      {
        level: body.level,
        message: body.message,
        requestId: body.request_id ?? null,
        correlationId: body.correlation_id ?? null,
        organizationId: body.organization_id ?? null,
        ...(body.context !== undefined ? { context: body.context } : {}),
      },
    );
    return reply.status(201).send(result);
  });

  app.get('/ops/logs', async (request, reply) => {
    const query = listLogsQuerySchema.parse(request.query);
    const result = await listRecentLogsUseCase(
      { logRepository: deps.logRepository },
      {
        limit: query.limit,
        ...(query.level !== undefined ? { level: query.level } : {}),
      },
    );
    return reply.status(200).send({
      items: result.entries,
      count: result.count,
      allowed_levels: ALLOWED_LOG_LEVELS,
    });
  });

  // ---- DR / backup ----------------------------------------------------------

  app.post('/ops/snapshots', async (request, reply) => {
    const body = createSnapshotBodySchema.parse(request.body);
    const organizationId = optionalOrganizationId(request.headers);
    const { snapshot } = await createSnapshotUseCase(
      {
        snapshotRepository: deps.snapshotRepository,
        sources: deps.sources,
        clock: { now: deps.clock },
        idGenerator: { generate: deps.idGenerator },
      },
      { organizationId, description: body.description },
    );
    return reply.status(201).send(serializeSnapshot(snapshot));
  });

  app.get('/ops/snapshots', async (request, reply) => {
    const query = z
      .object({ limit: z.coerce.number().int().min(1).max(100).default(20) })
      .parse(request.query);
    const { items } = await listSnapshotsUseCase(
      {
        snapshotRepository: deps.snapshotRepository,
        sources: deps.sources,
        clock: { now: deps.clock },
        idGenerator: { generate: deps.idGenerator },
      },
      query.limit,
    );
    return reply.status(200).send({ items: items.map(serializeSnapshot), count: items.length });
  });

  app.get('/ops/snapshots/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const snapshot = await getSnapshotUseCase(
      {
        snapshotRepository: deps.snapshotRepository,
        sources: deps.sources,
        clock: { now: deps.clock },
        idGenerator: { generate: deps.idGenerator },
      },
      id,
    );
    return reply.status(200).send(serializeSnapshot(snapshot));
  });

  app.post('/ops/snapshots/:id/restore', async (request, reply) => {
    const { id } = request.params as { id: string };
    const result = await restoreSnapshotUseCase(
      {
        snapshotRepository: deps.snapshotRepository,
        sources: deps.sources,
        clock: { now: deps.clock },
        idGenerator: { generate: deps.idGenerator },
      },
      id,
    );
    return reply.status(200).send({
      restored: result.restored,
      entity_count: result.entityCount,
      snapshot_id: result.snapshot.id,
      snapshot_description: result.snapshot.description,
    });
  });
}

/** سریال‌سازی snapshot برای پاسخ HTTP (بدون dump کامل data). */
function serializeSnapshot(snapshot: {
  id: string;
  organizationId: string | null;
  description: string;
  createdAt: Date;
  data: Record<string, unknown>;
}) {
  const sourceSizes: Record<string, number> = {};
  for (const [key, value] of Object.entries(snapshot.data)) {
    sourceSizes[key] = Array.isArray(value) ? value.length : 1;
  }
  return {
    id: snapshot.id,
    organization_id: snapshot.organizationId,
    description: snapshot.description,
    created_at: snapshot.createdAt.toISOString(),
    sources: sourceSizes,
  };
}
