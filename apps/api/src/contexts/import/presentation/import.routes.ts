/**
 * Import context — routeهای Fastify.
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} که error handler سراسری انجام می‌دهد.
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 *
 * احراز هویت: سازمان از هدر `x-organization-id` خوانده می‌شود (در فاز P3.10 با
 * auth guard واقعی جایگزین می‌شود).
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { dryRunImportUseCase } from '../application/dry-run.js';
import { commitImportUseCase } from '../application/commit.js';
import { getImportReportUseCase } from '../application/get-report.js';
import {
  deleteMappingUseCase,
  listMappingsUseCase,
  saveMappingUseCase,
} from '../application/mappings.js';
import { TenantRequiredError } from '../domain/errors.js';
import type { ImportBatchRepository, ImportMappingRepository } from '../application/ports.js';
import { InMemoryImportMappingRepository } from '../infrastructure/in-memory.repositories.js';
import type {
  CategoryRepository,
  DesignRepository,
  FamilyRepository,
  SkuRepository,
} from '../../catalog/application/ports.js';
import type { Clock, IdGenerator } from '../application/ports.js';

/** schema بدنه POST /import/dry-run. */
const dryRunBodySchema = z.object({
  batch_id: z.string().min(1).max(128),
  content: z.string().min(1),
  mime: z.string().min(1).optional(),
  filename: z.string().min(1).max(255).optional(),
  mapping_id: z.string().min(1).max(128).optional(),
  column_map: z.record(z.string()).optional(),
  default_category_id: z.string().min(1).optional(),
});

/** schema بدنه POST /import/commit. */
const commitBodySchema = z.object({
  batch_id: z.string().min(1).max(128),
  limit: z.coerce.number().int().min(1).max(100000).optional(),
  default_category_id: z.string().min(1).optional(),
});

/** schema بدنه POST /import/mappings. */
const mappingBodySchema = z.object({
  name: z.string().min(1).max(100),
  format: z.string().min(1).max(16),
  column_map: z.record(z.string()),
});

/** وابستگی‌های routeهای import. */
export interface ImportRoutesDeps {
  batchRepository: ImportBatchRepository;
  skuRepository: SkuRepository;
  designRepository: DesignRepository;
  familyRepository: FamilyRepository;
  categoryRepository: CategoryRepository;
  idGenerator: IdGenerator;
  clock: Clock;
  /** اختیاری: registry نگاشت؛ بدون آن یک نمونه in-memory محلی ساخته می‌شود. */
  mappingRepository?: ImportMappingRepository | undefined;
  /** registry adapterهای intake (تزریق‌شدنی برای تست). */
  parseIntake(content: string, mime?: string, filename?: string): {
    format: string;
    records: import('../domain/import-batch.js').RawRecord[];
  };
}

/** خواندن شناسه سازمان از هدر tenant. */
function requireOrganizationId(request: { headers: Record<string, unknown> }): string {
  const raw = request.headers['x-organization-id'];
  const value = typeof raw === 'string' ? raw : undefined;
  if (!value) {
    throw new TenantRequiredError();
  }
  return value;
}

/** ثبت Routeهای زمینه import. */
export function registerImportRoutes(app: FastifyInstance, deps: ImportRoutesDeps): void {
  const mappingRepository =
    deps.mappingRepository ?? new InMemoryImportMappingRepository();

  // ---- پروفایل‌های نگاشت (mapping wizard) ---------------------------------
  app.post('/api/v1/import/mappings', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const body = mappingBodySchema.parse(request.body);
    const mapping = await saveMappingUseCase(
      { mappingRepository, idGenerator: deps.idGenerator, clock: deps.clock },
      {
        organizationId,
        name: body.name,
        format: body.format,
        columnMap: body.column_map,
      },
    );
    return reply.status(201).send({ data: mapping });
  });

  app.get('/api/v1/import/mappings', async (request) => {
    const organizationId = requireOrganizationId(request);
    const items = await listMappingsUseCase({ mappingRepository }, organizationId);
    return { data: items, total: items.length };
  });

  app.delete('/api/v1/import/mappings/:id', async (request) => {
    const organizationId = requireOrganizationId(request);
    const { id } = request.params as { id: string };
    await deleteMappingUseCase({ mappingRepository }, { organizationId, id });
    return { data: { removed: true } };
  });

  // ---- dry-run (بدون تغییر پایدار) ---------------------------------------
  app.post('/api/v1/import/dry-run', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const body = dryRunBodySchema.parse(request.body);
    const report = await dryRunImportUseCase(
      {
        designRepository: deps.designRepository,
        familyRepository: deps.familyRepository,
        skuRepository: deps.skuRepository,
        categoryRepository: deps.categoryRepository,
        mappingRepository,
        parseIntake: deps.parseIntake,
      },
      {
        organizationId,
        batchId: body.batch_id,
        content: body.content,
        ...(body.default_category_id !== undefined ? { defaultCategoryId: body.default_category_id } : {}),
        ...(body.mime !== undefined ? { mime: body.mime } : {}),
        ...(body.filename !== undefined ? { filename: body.filename } : {}),
        ...(body.mapping_id !== undefined ? { mappingId: body.mapping_id } : {}),
        ...(body.column_map !== undefined ? { columnMap: body.column_map } : {}),
      },
    );

    // ذخیره گزارش dry-run برای idempotency commit بعدی (اگر batch تازه است).
    const existing = await deps.batchRepository.findByBatchId(
      organizationId,
      body.batch_id,
    );
    if (existing === null) {
      await deps.batchRepository.create({
        batchId: body.batch_id,
        organizationId,
        status: 'dry_run',
        format: report.format,
        createdAt: deps.clock.now(),
        dryRunReport: report,
        reconciliationReport: null,
      });
    }

    return reply.status(200).send({ report });
  });

  // ---- commit (idempotent با batchId، قابل ازسرگیری با limit) --------------
  app.post('/api/v1/import/commit', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const body = commitBodySchema.parse(request.body);
    const result = await commitImportUseCase(
      {
        batchRepository: deps.batchRepository,
        skuRepository: deps.skuRepository,
        designRepository: deps.designRepository,
        categoryRepository: deps.categoryRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId,
        batchId: body.batch_id,
        ...(body.limit !== undefined ? { limit: body.limit } : {}),
        ...(body.default_category_id !== undefined ? { defaultCategoryId: body.default_category_id } : {}),
      },
    );
    return reply.status(200).send({
      batch_id: result.batchId,
      idempotent_replay: result.idempotentReplay,
      complete: result.complete,
      reconciliation: result.reconciliation,
    });
  });

  // ---- گزارش batch --------------------------------------------------------
  app.get('/api/v1/import/batches/:batchId/report', async (request, reply) => {
    const organizationId = requireOrganizationId(request);
    const { batchId } = request.params as { batchId: string };
    const result = await getImportReportUseCase(
      { batchRepository: deps.batchRepository },
      { organizationId, batchId },
    );
    return reply.send({
      batch_id: result.batchId,
      status: result.status,
      dry_run: result.dryRun,
      reconciliation: result.reconciliation,
      progress: result.progress,
    });
  });
}