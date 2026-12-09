/**
 * Import context — تست‌های واحد با repositoryهای in-memory.
 *
 * پوشش: intake CSV/XLSX/JSON با adapter registry و detection بر اساس
 * mime/extension، mapping رکوردها به تعاریف catalog، dry-run بدون تغییر پایدار،
 * commit idempotent با batchId، و reconciliation report.
 */

import { describe, it, expect, beforeEach } from 'vitest';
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
  createSkuUseCase,
} from '../catalog/application/create-sku.js';
import {
  createDefaultIntakeRegistry,
  IntakeAdapterRegistry,
  CsvIntakeAdapter,
  JsonIntakeAdapter,
  XlsxIntakeAdapter,
} from './infrastructure/intake.adapters.js';
import { dryRunImportUseCase } from './application/dry-run.js';
import { commitImportUseCase } from './application/commit.js';
import { getImportReportUseCase } from './application/get-report.js';
import { UnknownFormatError, ImportBatchNotFoundError } from './domain/errors.js';
import type { Clock, IdGenerator } from './application/ports.js';

/** ساعت قطعی برای تست. */
function fixedClock(start = new Date('2026-01-01T00:00:00Z')): Clock {
  let current = start.getTime();
  return { now: () => new Date(current++) };
}

/** تولیدکننده شناسه قطعی برای تست. */
function sequentialIdGenerator(prefix = 'imp-'): IdGenerator {
  let counter = 0;
  return { generate: () => `${prefix}${(counter += 1)}` };
}

const ORG = 'org-1';

describe('import — adapter registry و detection', () => {
  it('تشخیص قالب بر اساس mime', () => {
    const registry = createDefaultIntakeRegistry();
    expect(registry.resolve('text/csv').format).toBe('csv');
    expect(
      registry.resolve(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ).format,
    ).toBe('xlsx');
    expect(registry.resolve('application/json').format).toBe('json');
  });

  it('تشخیص قالب بر اساس پسوند وقتی mime نامشخص است', () => {
    const registry = createDefaultIntakeRegistry();
    expect(registry.resolve(undefined, 'data.CSV').format).toBe('csv');
    expect(registry.resolve('', 'report.xlsx').format).toBe('xlsx');
    expect(registry.resolve(undefined, 'records.json').format).toBe('json');
  });

  it('قالب ناشناخته خطای UnknownFormatError می‌دهد', () => {
    const registry = createDefaultIntakeRegistry();
    expect(() => registry.resolve('application/pdf', 'file.pdf')).toThrow(
      UnknownFormatError,
    );
    expect(() => registry.resolve(undefined, 'file.txt')).toThrow(UnknownFormatError);
  });

  it('adapter JSON آرایه ساده و object با items را تجزیه می‌کند', () => {
    const adapter = new JsonIntakeAdapter();
    const plain = adapter.parse('[{"skuCode":"A-1"},{"skuCode":"A-2"}]');
    expect(plain).toHaveLength(2);
    expect(plain[0].row).toBe(1);
    const wrapped = adapter.parse('{"items":[{"skuCode":"B-1"}]}');
    expect(wrapped).toHaveLength(1);
  });

  it('adapter CSV هدر و نقل‌قول دوتایی را پشتیبانی می‌کند', () => {
    const adapter = new CsvIntakeAdapter();
    const records = adapter.parse(
      'skuCode,designId,description\nA-1,design-1,"توضیح, با کاما"\n',
    );
    expect(records).toHaveLength(1);
    expect(records[0].data['skuCode']).toBe('A-1');
    expect(records[0].data['description']).toBe('توضیح, با کاما');
  });

  it('adapter XLSX (SpreadsheetML) هدر و ردیف‌ها را تجزیه می‌کند', () => {
    const adapter = new XlsxIntakeAdapter();
    const xml =
      '<Workbook><Worksheet><Table>' +
      '<Row><Cell><Data ss:Type="String">skuCode</Data></Cell><Cell><Data ss:Type="String">designId</Data></Cell></Row>' +
      '<Row><Cell><Data ss:Type="String">A-1</Data></Cell><Cell><Data ss:Type="String">design-1</Data></Cell></Row>' +
      '</Table></Worksheet></Workbook>';
    const records = adapter.parse(xml);
    expect(records).toHaveLength(1);
    expect(records[0].data['skuCode']).toBe('A-1');
    expect(records[0].data['designId']).toBe('design-1');
  });

  it('registry خالی بدون adapter خطا می‌دهد', () => {
    const registry = new IntakeAdapterRegistry();
    expect(() => registry.resolve('text/csv')).toThrow(UnknownFormatError);
  });
});

describe('import — dry-run بدون تغییر پایدار', () => {
  let familyRepository: InMemoryFamilyRepository;
  let designRepository: InMemoryDesignRepository;
  let skuRepository: InMemorySkuRepository;
  let categoryRepository: InMemoryCategoryRepository;
  let clock: Clock;
  let idGenerator: IdGenerator;
  let designId: string;
  let categoryId: string;

  beforeEach(async () => {
    familyRepository = new InMemoryFamilyRepository();
    designRepository = new InMemoryDesignRepository();
    skuRepository = new InMemorySkuRepository();
    const brandRepository = new InMemoryBrandRepository();
    categoryRepository = new InMemoryCategoryRepository();
    clock = fixedClock();
    idGenerator = sequentialIdGenerator();

    const brand = await createBrandUseCase(
      { brandRepository, clock, idGenerator },
      { organizationId: ORG, code: 'brand-1', name: 'برند' },
    );
    const category = await createCategoryUseCase(
      { categoryRepository, brandRepository, clock, idGenerator },
      { organizationId: ORG, brandId: brand.id, code: 'cat-1', name: 'دسته' },
    );
    categoryId = category.id;
    const family = await createFamilyUseCase(
      { familyRepository, clock, idGenerator },
      { organizationId: ORG, code: 'ring-gold', name: 'انگشتر طلا' },
    );
    const design = await createDesignUseCase(
      { designRepository, familyRepository, clock, idGenerator },
      {
        organizationId: ORG,
        familyId: family.id,
        code: 'ring-123',
        name: 'انگشتر طرح ۱۲۳',
      },
    );
    designId = design.id;
  });

  function makeDeps() {
    const registry = createDefaultIntakeRegistry();
    return {
      designRepository,
      familyRepository,
      skuRepository,
      categoryRepository,
      parseIntake: (content: string, mime?: string, filename?: string) =>
        registry.parseIntake(content, mime, filename),
    };
  }

  it('dry-run JSON: valid/invalid/skipped و row errors', async () => {
    const content = JSON.stringify([
      { skuCode: 'SKU-001', designId },
      { skuCode: 'SKU-002', familyId: 'ring-gold', categoryCode: 'cat-1' },
      { skuCode: 'bad sku!', designId },
      { designId },
      { skuCode: 'SKU-003', designId: 'design-missing' },
      { skuCode: 'SKU-004', designId },
    ]);
    const report = await dryRunImportUseCase(makeDeps(), {
      organizationId: ORG,
      batchId: 'batch-dry-1',
      content,
      mime: 'application/json',
      defaultCategoryId: categoryId,
    });
    expect(report.format).toBe('json');
    expect(report.totalRows).toBe(6);
    expect(report.valid).toBe(3);
    expect(report.invalid).toBe(2);
    expect(report.skipped).toBe(1);
    expect(report.rowErrors.map((e) => e.code)).toEqual([
      'INVALID_SKU_CODE',
      'MISSING_REQUIRED_FIELD',
      'MAPPING_MISS',
    ]);
    expect(report.mapped.map((m) => m.skuCode)).toEqual(['SKU-001', 'SKU-002', 'SKU-004']);
    expect(report.mapped[1].categoryId).toBe(categoryId);
    // dry-run هیچ SKU نساخته است.
    expect(await skuRepository.listByOrganization(ORG)).toHaveLength(0);
  });

  it('dry-run CSV با detection از mime', async () => {
    const content = 'skuCode,designId\nSKU-C1,DESIGN_PLACEHOLDER\n';
    // designId واقعی را داخل CSV می‌گذاریم.
    const csv = `skuCode,designId\nSKU-C1,${designId}\n`;
    void content;
    const report = await dryRunImportUseCase(makeDeps(), {
      organizationId: ORG,
      batchId: 'batch-dry-2',
      content: csv,
      mime: 'text/csv',
      defaultCategoryId: categoryId,
    });
    expect(report.format).toBe('csv');
    expect(report.valid).toBe(1);
    expect(report.mapped[0].skuCode).toBe('SKU-C1');
  });

  it('dry-run XLSX (SpreadsheetML) با detection از پسوند', async () => {
    const xml =
      '<Workbook><Worksheet><Table>' +
      '<Row><Cell><Data ss:Type="String">skuCode</Data></Cell><Cell><Data ss:Type="String">designId</Data></Cell></Row>' +
      `<Row><Cell><Data ss:Type="String">SKU-X1</Data></Cell><Cell><Data ss:Type="String">${designId}</Data></Cell></Row>` +
      '</Table></Worksheet></Workbook>';
    const report = await dryRunImportUseCase(makeDeps(), {
      organizationId: ORG,
      batchId: 'batch-dry-3',
      content: xml,
      filename: 'sheet.xlsx',
      defaultCategoryId: categoryId,
    });
    expect(report.format).toBe('xlsx');
    expect(report.valid).toBe(1);
  });

  it('dry-run duplicate در catalog موجود invalid می‌شود', async () => {
    await createSkuUseCase(
      { skuRepository, designRepository, categoryRepository, idGenerator, clock },
      { organizationId: ORG, designId, categoryId, skuCode: 'SKU-EXIST' },
    );
    const report = await dryRunImportUseCase(makeDeps(), {
      organizationId: ORG,
      batchId: 'batch-dry-4',
      content: JSON.stringify([{ skuCode: 'SKU-EXIST', designId }]),
      mime: 'application/json',
      defaultCategoryId: categoryId,
    });
    expect(report.valid).toBe(0);
    expect(report.invalid).toBe(1);
    expect(report.rowErrors[0].code).toBe('DUPLICATE_SKU_CODE');
  });
});

describe('import — commit idempotent و reconciliation', () => {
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
    const brandRepository = new InMemoryBrandRepository();
    categoryRepository = new InMemoryCategoryRepository();
    clock = fixedClock();
    idGenerator = sequentialIdGenerator();

    const brand = await createBrandUseCase(
      { brandRepository, clock, idGenerator },
      { organizationId: ORG, code: 'brand-2', name: 'برند' },
    );
    const category = await createCategoryUseCase(
      { categoryRepository, brandRepository, clock, idGenerator },
      { organizationId: ORG, brandId: brand.id, code: 'cat-2', name: 'دسته' },
    );
    categoryId = category.id;
    const family = await createFamilyUseCase(
      { familyRepository, clock, idGenerator },
      { organizationId: ORG, code: 'necklace-gold', name: 'گردنبند طلا' },
    );
    const design = await createDesignUseCase(
      { designRepository, familyRepository, clock, idGenerator },
      {
        organizationId: ORG,
        familyId: family.id,
        code: 'necklace-9',
        name: 'گردنبند طرح ۹',
      },
    );
    designId = design.id;
  });

  function makeDeps() {
    const registry = createDefaultIntakeRegistry();
    return {
      designRepository,
      familyRepository,
      skuRepository,
      categoryRepository,
      parseIntake: (content: string, mime?: string, filename?: string) =>
        registry.parseIntake(content, mime, filename),
    };
  }

  async function seedDryRun(batchId: string): Promise<void> {
    const content = JSON.stringify([
      { skuCode: 'SKU-A1', designId },
      { skuCode: 'SKU-A2', designId },
      { skuCode: 'bad sku', designId },
      { designId },
    ]);
    const report = await dryRunImportUseCase(makeDeps(), {
      organizationId: ORG,
      batchId,
      content,
      mime: 'application/json',
      defaultCategoryId: categoryId,
    });
    await batchRepository.create({
      batchId,
      organizationId: ORG,
      status: 'dry_run',
      format: report.format,
      createdAt: clock.now(),
      dryRunReport: report,
      reconciliationReport: null,
    });
  }

  it('commit رکوردهای valid را می‌سازد و reconciliation می‌دهد', async () => {
    await seedDryRun('batch-c1');
    const result = await commitImportUseCase(
      {
        batchRepository,
        skuRepository,
        designRepository,
        categoryRepository,
        idGenerator,
        clock,
      },
      { organizationId: ORG, batchId: 'batch-c1' },
    );
    expect(result.idempotentReplay).toBe(false);
    expect(result.reconciliation.created).toBe(2);
    expect(result.reconciliation.duplicates).toBe(0);
    expect(result.reconciliation.missingRequiredField).toBe(1);
    expect(result.reconciliation.totalRows).toBe(4);
    expect(await skuRepository.listByOrganization(ORG)).toHaveLength(2);
  });

  it('اجرای دوباره همان batchId بدون تغییر پایدار دوم و با همان نتیجه اول', async () => {
    await seedDryRun('batch-c2');
    const deps = {
      batchRepository,
      skuRepository,
      designRepository,
      categoryRepository,
      idGenerator,
      clock,
    };
    const first = await commitImportUseCase(deps, {
      organizationId: ORG,
      batchId: 'batch-c2',
    });
    expect(first.idempotentReplay).toBe(false);
    expect(first.reconciliation.created).toBe(2);

    const second = await commitImportUseCase(deps, {
      organizationId: ORG,
      batchId: 'batch-c2',
    });
    expect(second.idempotentReplay).toBe(true);
    expect(second.reconciliation).toEqual(first.reconciliation);
    // هیچ SKU اضافه‌ای ساخته نشده است.
    expect(await skuRepository.listByOrganization(ORG)).toHaveLength(2);
  });

  it('commit بدون dry-run قبلی خطای batch not found می‌دهد', async () => {
    await expect(
      commitImportUseCase(
        { batchRepository, skuRepository, designRepository, categoryRepository, idGenerator, clock },
        { organizationId: ORG, batchId: 'batch-missing' },
      ),
    ).rejects.toMatchObject({ code: 'IMPORT_BATCH_NOT_FOUND' });
    expect(ImportBatchNotFoundError).toBeDefined();
  });

  it('گزارش batch ذخیره‌شده قابل خواندن است', async () => {
    await seedDryRun('batch-c3');
    const report = await getImportReportUseCase(
      { batchRepository },
      { organizationId: ORG, batchId: 'batch-c3' },
    );
    expect(report.status).toBe('dry_run');
    expect(report.dryRun?.valid).toBe(2);
    expect(report.reconciliation).toBeNull();

    await commitImportUseCase(
      { batchRepository, skuRepository, designRepository, categoryRepository, idGenerator, clock },
      { organizationId: ORG, batchId: 'batch-c3' },
    );
    const after = await getImportReportUseCase(
      { batchRepository },
      { organizationId: ORG, batchId: 'batch-c3' },
    );
    expect(after.status).toBe('committed');
    expect(after.reconciliation?.created).toBe(2);
  });

  it('batch ناشناخته در گزارش خطا می‌دهد', async () => {
    await expect(
      getImportReportUseCase(
        { batchRepository },
        { organizationId: ORG, batchId: 'nope' },
      ),
    ).rejects.toMatchObject({ code: 'IMPORT_BATCH_NOT_FOUND' });
  });


  it('commit counts duplicates and mappingMisses in reconciliation', async () => {
    // Hand-built dry-run report: row 2 duplicates row 1 (same skuCode), row 3 maps to a missing design.
    const report = {
      batchId: 'batch-c4',
      organizationId: ORG,
      format: 'json',
      totalRows: 3,
      valid: 3,
      invalid: 0,
      skipped: 0,
      rowErrors: [],
      mapped: [
        { row: 1, organizationId: ORG, designId, categoryId, skuCode: 'SKU-DUP', barcode: null, description: '' },
        { row: 2, organizationId: ORG, designId, categoryId, skuCode: 'SKU-DUP', barcode: null, description: '' },
        { row: 3, organizationId: ORG, designId: 'design-ghost', categoryId, skuCode: 'SKU-GHOST', barcode: null, description: '' },
      ],
    };
    await batchRepository.create({
      batchId: 'batch-c4',
      organizationId: ORG,
      status: 'dry_run',
      format: report.format,
      createdAt: clock.now(),
      dryRunReport: report,
      reconciliationReport: null,
    });
    const result = await commitImportUseCase(
      { batchRepository, skuRepository, designRepository, categoryRepository, idGenerator, clock },
      { organizationId: ORG, batchId: 'batch-c4' },
    );
    expect(result.idempotentReplay).toBe(false);
    expect(result.reconciliation.created).toBe(1);
    expect(result.reconciliation.duplicates).toBe(1);
    expect(result.reconciliation.mappingMisses).toBe(1);
    expect(result.reconciliation.rowErrors.map((e) => e.code)).toEqual(['DUPLICATE_SKU_CODE', 'DESIGN_NOT_FOUND']);
    expect(await skuRepository.listByOrganization(ORG)).toHaveLength(1);
  });
});
