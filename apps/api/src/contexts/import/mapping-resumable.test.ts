/**
 * Import context P13.20 — mapping wizard، duplicate درون فایل، commit قابل ازسرگیری.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerImportRoutes } from './presentation/import.routes.js';
import {
  InMemoryImportBatchRepository,
  InMemoryImportMappingRepository,
} from './infrastructure/in-memory.repositories.js';
import {
  InMemoryBrandRepository,
  InMemoryCategoryRepository,
  InMemoryFamilyRepository,
  InMemoryDesignRepository,
  InMemorySkuRepository,
} from '../catalog/infrastructure/in-memory.repositories.js';
import { createBrandUseCase } from '../catalog/application/create-brand.js';
import { createCategoryUseCase } from '../catalog/application/create-category.js';
import { createFamilyUseCase } from '../catalog/application/create-family.js';
import { createDesignUseCase } from '../catalog/application/create-design.js';
import { createDefaultIntakeRegistry } from './infrastructure/intake.adapters.js';
import { dryRunImportUseCase } from './application/dry-run.js';
import { commitImportUseCase } from './application/commit.js';
import {
  deleteMappingUseCase,
  listMappingsUseCase,
  saveMappingUseCase,
} from './application/mappings.js';
import { createMapping } from './domain/mapping.js';
import { FixedClock, SequentialIdGenerator } from '../production/infrastructure/in-memory.repositories.js';
import type { Clock, IdGenerator } from './application/ports.js';

const ORG = 'org-import-p1320';

function fixedClock(): Clock {
  let current = new Date('2026-02-01T00:00:00Z').getTime();
  return { now: () => new Date(current++) };
}

function sequentialIds(prefix = 'm20-'): IdGenerator {
  let counter = 0;
  return { generate: () => prefix + String(counter += 1) };
}

describe('import P13.20 — mapping wizard', () => {
  it('ساخت پروفایل معتبر و اعتبارسنجی نام/قالب', () => {
    const now = new Date('2026-02-01T00:00:00Z');
    const mapping = createMapping({
      id: 'map-1',
      organizationId: ORG,
      name: 'csv supplier',
      format: 'csv',
      columnMap: { skuCode: 'code', designId: 'design', description: 'desc' },
      now,
    });
    expect(mapping.columnMap['skuCode']).toBe('code');
    expect(() =>
      createMapping({ id: 'x', organizationId: ORG, name: 'a', format: 'csv', columnMap: { skuCode: 'c' }, now }),
    ).toThrowError('حداقل');
    expect(() =>
      createMapping({ id: 'x', organizationId: ORG, name: 'ok', format: 'xml', columnMap: { skuCode: 'c' }, now }),
    ).toThrowError('csv/xlsx/json');
  });

  it('skuCode الزامی، هدف ناشناخته و مبدا تکراری رد می‌شود', () => {
    const now = new Date('2026-02-01T00:00:00Z');
    const base = { id: 'x', organizationId: ORG, name: 'ok', format: 'csv', now };
    expect(() => createMapping({ ...base, columnMap: { designId: 'd' } })).toThrowError('skuCode');
    expect(() => createMapping({ ...base, columnMap: { skuCode: 'c', price: 'p' } })).toThrowError('ناشناخته');
    expect(() => createMapping({ ...base, columnMap: { skuCode: 'c', barcode: 'c' } })).toThrowError('تکراری');
    expect(() => createMapping({ ...base, columnMap: { skuCode: '  ' } })).toThrowError('خالی');
  });

  it('ذخیره با نام یکسان به‌روزرسانی می‌کند؛ حذف ناموجود 404 می‌دهد', async () => {
    const repo = new InMemoryImportMappingRepository();
    const deps = { mappingRepository: repo, idGenerator: sequentialIds(), clock: fixedClock() };
    const first = await saveMappingUseCase(deps, {
      organizationId: ORG, name: 'wiz', format: 'csv', columnMap: { skuCode: 'code' },
    });
    const second = await saveMappingUseCase(deps, {
      organizationId: ORG, name: 'wiz', format: 'json', columnMap: { skuCode: 'sku', barcode: 'bar' },
    });
    expect(second.id).toBe(first.id);
    expect(second.format).toBe('json');
    expect(await listMappingsUseCase({ mappingRepository: repo }, ORG)).toHaveLength(1);
    await deleteMappingUseCase({ mappingRepository: repo }, { organizationId: ORG, id: first.id });
    expect(await listMappingsUseCase({ mappingRepository: repo }, ORG)).toHaveLength(0);
    await expect(
      deleteMappingUseCase({ mappingRepository: repo }, { organizationId: ORG, id: first.id }),
    ).rejects.toMatchObject({ code: 'MAPPING_NOT_FOUND' });
  });
});

describe('import P13.20 — dry-run با نگاشت و duplicate درون فایل', () => {
  let familyRepository: InMemoryFamilyRepository;
  let designRepository: InMemoryDesignRepository;
  let skuRepository: InMemorySkuRepository;
  let categoryRepository: InMemoryCategoryRepository;
  let mappingRepository: InMemoryImportMappingRepository;
  let clock: Clock;
  let idGenerator: IdGenerator;
  let designId: string;
  let categoryId: string;

  beforeEach(async () => {
    familyRepository = new InMemoryFamilyRepository();
    designRepository = new InMemoryDesignRepository();
    skuRepository = new InMemorySkuRepository();
    categoryRepository = new InMemoryCategoryRepository();
    mappingRepository = new InMemoryImportMappingRepository();
    clock = fixedClock();
    idGenerator = sequentialIds();
    const brandRepository = new InMemoryBrandRepository();
    const brand = await createBrandUseCase(
      { brandRepository, clock, idGenerator },
      { organizationId: ORG, code: 'brand-map', name: 'برند' },
    );
    const category = await createCategoryUseCase(
      { categoryRepository, brandRepository, clock, idGenerator },
      { organizationId: ORG, brandId: brand.id, code: 'cat-map', name: 'دسته' },
    );
    categoryId = category.id;
    const family = await createFamilyUseCase(
      { familyRepository, clock, idGenerator },
      { organizationId: ORG, code: 'ring-gold', name: 'انگشتر طلا' },
    );
    const design = await createDesignUseCase(
      { designRepository, familyRepository, clock, idGenerator },
      { organizationId: ORG, familyId: family.id, code: 'ring-1', name: 'طرح ۱' },
    );
    designId = design.id;
  });

  function dryDeps() {
    const registry = createDefaultIntakeRegistry();
    return {
      designRepository,
      familyRepository,
      skuRepository,
      categoryRepository,
      mappingRepository,
      parseIntake: (content: string, mime?: string, filename?: string) =>
        registry.parseIntake(content, mime, filename),
    };
  }

  it('columnMap مستقیم ستون‌های سفارشی را نگاشت می‌کند', async () => {
    const content = JSON.stringify([{ code: 'MAP-1', طرح: designId }]);
    const report = await dryRunImportUseCase(dryDeps(), {
      organizationId: ORG,
      batchId: 'map-direct',
      content,
      mime: 'application/json',
      columnMap: { skuCode: 'code', designId: 'طرح' },
      defaultCategoryId: categoryId,
    });
    expect(report.valid).toBe(1);
    expect(report.mapped[0].skuCode).toBe('MAP-1');
  });

  it('mapping_id ذخیره‌شده اعمال می‌شود؛ ناموجود 404 می‌دهد', async () => {
    const saved = await saveMappingUseCase(
      { mappingRepository, idGenerator, clock },
      { organizationId: ORG, name: 'csv1', format: 'csv', columnMap: { skuCode: 'code', familyId: 'fam' } },
    );
    const content = 'code,fam\nMAP-2,ring-gold\n';
    const report = await dryRunImportUseCase(dryDeps(), {
      organizationId: ORG,
      batchId: 'map-saved',
      content,
      mime: 'text/csv',
      mappingId: saved.id,
      defaultCategoryId: categoryId,
    });
    expect(report.valid).toBe(1);
    expect(report.mapped[0].skuCode).toBe('MAP-2');
    await expect(
      dryRunImportUseCase(dryDeps(), {
        organizationId: ORG, batchId: 'map-miss', content: '[]',
        mime: 'application/json', mappingId: 'ghost',
      }),
    ).rejects.toMatchObject({ code: 'MAPPING_NOT_FOUND' });
  });

  it('تکرار skuCode در همین فایل DUPLICATE_IN_BATCH می‌شود', async () => {
    const content = JSON.stringify([
      { skuCode: 'DUP-1', designId },
      { skuCode: 'DUP-1', designId },
      { skuCode: 'DUP-2', designId },
    ]);
    const report = await dryRunImportUseCase(dryDeps(), {
      organizationId: ORG, batchId: 'dup-in-batch', content, mime: 'application/json',
      defaultCategoryId: categoryId,
    });
    expect(report.totalRows).toBe(3);
    expect(report.valid).toBe(2);
    expect(report.invalid).toBe(1);
    expect(report.rowErrors.map((e) => e.code)).toEqual(['DUPLICATE_IN_BATCH']);
    expect(report.mapped.map((m) => m.skuCode)).toEqual(['DUP-1', 'DUP-2']);
  });
});

describe('import P13.20 — commit چندمرحله‌ای قابل ازسرگیری', () => {
  let batchRepository: InMemoryImportBatchRepository;
  let familyRepository: InMemoryFamilyRepository;
  let designRepository: InMemoryDesignRepository;
  let skuRepository: InMemorySkuRepository;
  let categoryRepository: InMemoryCategoryRepository;
  let clock: Clock;
  let idGenerator: IdGenerator;
  let designId: string;
  let categoryId: string;

  beforeEach(async () => {
    batchRepository = new InMemoryImportBatchRepository();
    familyRepository = new InMemoryFamilyRepository();
    designRepository = new InMemoryDesignRepository();
    skuRepository = new InMemorySkuRepository();
    categoryRepository = new InMemoryCategoryRepository();
    clock = fixedClock();
    idGenerator = sequentialIds();
    const brandRepository = new InMemoryBrandRepository();
    const brand = await createBrandUseCase(
      { brandRepository, clock, idGenerator },
      { organizationId: ORG, code: 'brand-resume', name: 'برند' },
    );
    const category = await createCategoryUseCase(
      { categoryRepository, brandRepository, clock, idGenerator },
      { organizationId: ORG, brandId: brand.id, code: 'cat-resume', name: 'دسته' },
    );
    categoryId = category.id;
    const family = await createFamilyUseCase(
      { familyRepository, clock, idGenerator },
      { organizationId: ORG, code: 'neck-gold', name: 'گردنبند طلا' },
    );
    const design = await createDesignUseCase(
      { designRepository, familyRepository, clock, idGenerator },
      { organizationId: ORG, familyId: family.id, code: 'neck-1', name: 'طرح ۱' },
    );
    designId = design.id;
    await batchRepository.create({
      batchId: 'resume-1',
      organizationId: ORG,
      status: 'dry_run',
      format: 'json',
      createdAt: clock.now(),
      dryRunReport: {
        batchId: 'resume-1',
        organizationId: ORG,
        format: 'json',
        totalRows: 3,
        valid: 3,
        invalid: 0,
        skipped: 0,
        rowErrors: [],
        mapped: [
          { row: 1, organizationId: ORG, designId, categoryId, skuCode: 'R-1', barcode: null, description: '' },
          { row: 2, organizationId: ORG, designId, categoryId, skuCode: 'R-2', barcode: null, description: '' },
          { row: 3, organizationId: ORG, designId, categoryId, skuCode: 'R-3', barcode: null, description: '' },
        ],
      },
      reconciliationReport: null,
    });
  });

  function commitDeps() {
    return { batchRepository, skuRepository, designRepository, categoryRepository, idGenerator, clock };
  }

  it('تکه‌تکه با limit جلو می‌رود و در پایان committed می‌شود', async () => {
    const first = await commitImportUseCase(commitDeps(), {
      organizationId: ORG, batchId: 'resume-1', limit: 1,
    });
    expect(first.complete).toBe(false);
    expect(first.idempotentReplay).toBe(false);
    expect(first.reconciliation.created).toBe(1);
    expect(await skuRepository.listByOrganization(ORG)).toHaveLength(1);

    const second = await commitImportUseCase(commitDeps(), {
      organizationId: ORG, batchId: 'resume-1', limit: 1,
    });
    expect(second.complete).toBe(false);
    expect(second.reconciliation.created).toBe(2);

    const third = await commitImportUseCase(commitDeps(), {
      organizationId: ORG, batchId: 'resume-1',
    });
    expect(third.complete).toBe(true);
    expect(third.reconciliation.created).toBe(3);
    expect(await skuRepository.listByOrganization(ORG)).toHaveLength(3);

    const replay = await commitImportUseCase(commitDeps(), {
      organizationId: ORG, batchId: 'resume-1',
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.complete).toBe(true);
    expect(replay.reconciliation).toEqual(third.reconciliation);
    expect(await skuRepository.listByOrganization(ORG)).toHaveLength(3);
  });
});

describe('import P13.20 — routeهای نگاشت و commit تکه‌تکه', () => {
  let app: FastifyInstance;
  let designId: string;
  let categoryId: string;
  const HEADERS = { 'x-organization-id': ORG };

  beforeAll(async () => {
    const familyRepository = new InMemoryFamilyRepository();
    const designRepository = new InMemoryDesignRepository();
    const skuRepository = new InMemorySkuRepository();
    const categoryRepository = new InMemoryCategoryRepository();
    const brandRepository = new InMemoryBrandRepository();
    const batchRepository = new InMemoryImportBatchRepository();
    const mappingRepository = new InMemoryImportMappingRepository();
    const clock = new FixedClock(new Date('2026-02-01T00:00:00.000Z'));
    const idGenerator = new SequentialIdGenerator('p1320');
    const brand = await createBrandUseCase(
      { brandRepository, clock, idGenerator },
      { organizationId: ORG, code: 'brand-route', name: 'برند' },
    );
    const category = await createCategoryUseCase(
      { categoryRepository, brandRepository, clock, idGenerator },
      { organizationId: ORG, brandId: brand.id, code: 'cat-route', name: 'دسته' },
    );
    categoryId = category.id;
    const family = await createFamilyUseCase(
      { familyRepository, clock, idGenerator },
      { organizationId: ORG, code: 'brace-gold', name: 'دستبند طلا' },
    );
    const design = await createDesignUseCase(
      { designRepository, familyRepository, clock, idGenerator },
      { organizationId: ORG, familyId: family.id, code: 'brace-1', name: 'طرح ۱' },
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
      mappingRepository,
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

  it('CRUD پروفایل نگاشت', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/import/mappings',
      headers: HEADERS,
      payload: { name: 'wiz1', format: 'csv', column_map: { skuCode: 'code', designId: 'design' } },
    });
    expect(created.statusCode).toBe(201);
    const mappingId = created.json().data.id as string;
    const listed = await app.inject({
      method: 'GET', url: '/api/v1/import/mappings', headers: HEADERS,
    });
    expect(listed.json().total).toBe(1);
    const bad = await app.inject({
      method: 'POST',
      url: '/api/v1/import/mappings',
      headers: HEADERS,
      payload: { name: 'bad', format: 'csv', column_map: { designId: 'design' } },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.code).toBe('INVALID_MAPPING');
    const removed = await app.inject({
      method: 'DELETE', url: '/api/v1/import/mappings/' + mappingId, headers: HEADERS,
    });
    expect(removed.statusCode).toBe(200);
    const missing = await app.inject({
      method: 'DELETE', url: '/api/v1/import/mappings/' + mappingId, headers: HEADERS,
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe('MAPPING_NOT_FOUND');
  });

  it('dry-run با mapping_id و commit تکه‌تکه با limit', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/import/mappings',
      headers: HEADERS,
      payload: { name: 'wiz2', format: 'json', column_map: { skuCode: 'code', designId: 'design' } },
    });
    const mappingId = created.json().data.id as string;
    const dry = await app.inject({
      method: 'POST',
      url: '/api/v1/import/dry-run',
      headers: HEADERS,
      payload: {
        batch_id: 'http-resume-1',
        content: JSON.stringify([{ code: 'H-1', design: designId }, { code: 'H-2', design: designId }]),
        mime: 'application/json',
        mapping_id: mappingId,
        default_category_id: categoryId,
      },
    });
    expect(dry.statusCode).toBe(200);
    expect(dry.json().report.valid).toBe(2);
    const part = await app.inject({
      method: 'POST',
      url: '/api/v1/import/commit',
      headers: HEADERS,
      payload: { batch_id: 'http-resume-1', limit: 1 },
    });
    expect(part.statusCode).toBe(200);
    expect(part.json().complete).toBe(false);
    const rest = await app.inject({
      method: 'POST',
      url: '/api/v1/import/commit',
      headers: HEADERS,
      payload: { batch_id: 'http-resume-1' },
    });
    expect(rest.json().complete).toBe(true);
    expect(rest.json().reconciliation.created).toBe(2);
    const report = await app.inject({
      method: 'GET',
      url: '/api/v1/import/batches/http-resume-1/report',
      headers: HEADERS,
    });
    expect(report.json().progress).toEqual({ processed: 2, total: 2, complete: true });
  });
});