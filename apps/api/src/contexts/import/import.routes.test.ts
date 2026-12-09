/**
 * Import context — تست‌های HTTP routeها با Fastify inject و repositoryهای in-memory.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerImportRoutes } from './presentation/import.routes.js';
import {
  InMemoryImportBatchRepository,
} from './infrastructure/in-memory.repositories.js';
import {
  InMemoryBrandRepository,
  InMemoryCategoryRepository,
  InMemoryFamilyRepository,
  InMemoryDesignRepository,
  InMemorySkuRepository,
} from '../catalog/infrastructure/in-memory.repositories.js';
import {
  createBrandUseCase,
} from '../catalog/application/create-brand.js';
import {
  createCategoryUseCase,
} from '../catalog/application/create-category.js';
import {
  createFamilyUseCase,
} from '../catalog/application/create-family.js';
import {
  createDesignUseCase,
} from '../catalog/application/create-design.js';
import {
  createDefaultIntakeRegistry,
} from './infrastructure/intake.adapters.js';
import {
  FixedClock,
  SequentialIdGenerator,
} from '../production/infrastructure/in-memory.repositories.js';

const ORGANIZATION = 'org-import-test';
const HEADERS = {
  'x-organization-id': ORGANIZATION,
};

let app: FastifyInstance;
let designId: string;
let categoryId: string;

beforeAll(async () => {
  const familyRepository = new InMemoryFamilyRepository();
  const designRepository = new InMemoryDesignRepository();
  const skuRepository = new InMemorySkuRepository();
  const brandRepository = new InMemoryBrandRepository();
  const categoryRepository = new InMemoryCategoryRepository();
  const batchRepository = new InMemoryImportBatchRepository();
  const clock = new FixedClock(new Date('2026-01-01T00:00:00.000Z'));
  const idGenerator = new SequentialIdGenerator('import-test');

  const brand = await createBrandUseCase(
    { brandRepository, clock, idGenerator },
    { organizationId: ORGANIZATION, code: 'brand-http', name: 'برند' },
  );
  const category = await createCategoryUseCase(
    { categoryRepository, brandRepository, clock, idGenerator },
    { organizationId: ORGANIZATION, brandId: brand.id, code: 'cat-http', name: 'دسته' },
  );
  categoryId = category.id;
  const family = await createFamilyUseCase(
    { familyRepository, clock, idGenerator },
    { organizationId: ORGANIZATION, code: 'ring-gold', name: 'انگشتر طلا' },
  );
  const design = await createDesignUseCase(
    { designRepository, familyRepository, clock, idGenerator },
    {
      organizationId: ORGANIZATION,
      familyId: family.id,
      code: 'ring-77',
      name: 'انگشتر طرح ۷۷',
    },
  );
  designId = design.id;

  app = Fastify();
  registerErrorHandler(app);
  const registry = createDefaultIntakeRegistry();
  registerImportRoutes(app, {
    batchRepository,
    skuRepository,
    designRepository,
    familyRepository,
    categoryRepository,
    idGenerator,
    clock,
    parseIntake: (content: string, mime?: string, filename?: string) =>
      registry.parseIntake(content, mime, filename),
  });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('import HTTP routes', () => {
  it('requires an organization header', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/import/dry-run',
      payload: { batch_id: 'b1', content: '[]', mime: 'application/json' },
    });
    expect(response.statusCode).toBe(400);
  });

  it('returns 400 for unknown format', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/import/dry-run',
      headers: HEADERS,
      payload: {
        batch_id: 'b-unknown',
        content: 'binary-blob',
        mime: 'application/pdf',
        filename: 'file.pdf',
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('UNKNOWN_FORMAT');
  });

  it('returns 400 for invalid body (zod)', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/import/dry-run',
      headers: HEADERS,
      payload: { content: '[]' },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('dry-run JSON بدون تغییر پایدار و با گزارش valid/invalid/skipped', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/import/dry-run',
      headers: HEADERS,
      payload: {
        batch_id: 'batch-http-1',
        content: JSON.stringify([
          { skuCode: 'HTTP-1', designId },
          { skuCode: 'bad sku', designId },
          { designId },
        ]),
        mime: 'application/json',
        default_category_id: categoryId,
      },
    });
    expect(response.statusCode).toBe(200);
    const report = response.json().report;
    expect(report.format).toBe('json');
    expect(report.totalRows).toBe(3);
    expect(report.valid).toBe(1);
    expect(report.invalid).toBe(1);
    expect(report.skipped).toBe(1);
    expect(report.rowErrors).toHaveLength(2);
  });

  it('dry-run CSV با detection از mime', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/import/dry-run',
      headers: HEADERS,
      payload: {
        batch_id: 'batch-http-2',
        content: `skuCode,designId\nHTTP-C1,${designId}\n`,
        mime: 'text/csv',
        default_category_id: categoryId,
      },
    });
    expect(response.statusCode).toBe(200);
    const report = response.json().report;
    expect(report.format).toBe('csv');
    expect(report.valid).toBe(1);
  });

  it('commit idempotent: اجرای دوباره همان batchId همان نتیجه اول را می‌دهد', async () => {
    const dryRun = await app.inject({
      method: 'POST',
      url: '/api/v1/import/dry-run',
      headers: HEADERS,
      payload: {
        batch_id: 'batch-http-3',
        content: JSON.stringify([
          { skuCode: 'HTTP-IDEM-1', designId },
          { skuCode: 'HTTP-IDEM-2', designId },
        ]),
        mime: 'application/json',
        default_category_id: categoryId,
      },
    });
    expect(dryRun.statusCode).toBe(200);
    expect(dryRun.json().report.valid).toBe(2);

    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/import/commit',
      headers: HEADERS,
      payload: { batch_id: 'batch-http-3' },
    });
    expect(first.statusCode).toBe(200);
    const firstBody = first.json();
    expect(firstBody.idempotent_replay).toBe(false);
    expect(firstBody.reconciliation.created).toBe(2);

    const second = await app.inject({
      method: 'POST',
      url: '/api/v1/import/commit',
      headers: HEADERS,
      payload: { batch_id: 'batch-http-3' },
    });
    expect(second.statusCode).toBe(200);
    const secondBody = second.json();
    expect(secondBody.idempotent_replay).toBe(true);
    expect(secondBody.reconciliation).toEqual(firstBody.reconciliation);
  });

  it('commit برای batch ناشناخته 404 می‌دهد', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/import/commit',
      headers: HEADERS,
      payload: { batch_id: 'batch-nope' },
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe('IMPORT_BATCH_NOT_FOUND');
  });

  it('reconciliation report از endpoint گزارش خوانده می‌شود', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/import/batches/batch-http-3/report',
      headers: HEADERS,
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.status).toBe('committed');
    expect(body.reconciliation.created).toBe(2);
    expect(body.reconciliation.duplicates).toBe(0);
    expect(body.reconciliation.missingRequiredField).toBe(0);
    expect(body.reconciliation.mappingMisses).toBe(0);
  });

  it('گزارش batch ناشناخته 404 می‌دهد', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/import/batches/batch-nope/report',
      headers: HEADERS,
    });
    expect(response.statusCode).toBe(404);
  });
});
