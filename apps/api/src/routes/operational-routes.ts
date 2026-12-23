/**
 * @jip/api — ثبت routeهای عملیاتی: کیفی، ورود داده (import)، ops.
 * برای رعایت سقف ۶۰۰ خط (ADR-020) از routes/index.ts جدا شده است.
 */

import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import type { CatalogRoutesDeps } from '../contexts/catalog/presentation/catalog.routes.js';
import type { ComplianceRoutesDeps } from '../contexts/compliance/presentation/compliance.routes.js';
import { systemClock, uuidGenerator } from '../contexts/memberships/application/ports.js';
import {
  InMemoryCategoryRepository,
  InMemoryFamilyRepository,
  InMemoryDesignRepository,
  InMemorySkuRepository,
} from '../contexts/catalog/infrastructure/in-memory.repositories.js';
import {
  registerKeifiRoutes,
  type KeifiRoutesDeps,
} from '../contexts/keifi/presentation/keifi.routes.js';
import {
  InMemoryTradeTemplateRepository,
  InMemoryTradeRepository,
  InMemoryDeliveryRepository,
  InMemoryPosTransactionRepository,
  InMemoryRepairOrderRepository,
} from '../contexts/keifi/infrastructure/in-memory.repositories.js';
import {
  KyselyTradeTemplateRepository,
  KyselyTradeRepository,
  KyselyDeliveryRepository,
  KyselyPosTransactionRepository,
  KyselyRepairOrderRepository,
} from '../contexts/keifi/infrastructure/kysely.repositories.js';
import {
  registerImportRoutes,
  type ImportRoutesDeps,
} from '../contexts/import/presentation/import.routes.js';
import {
  InMemoryImportBatchRepository,
  InMemoryImportMappingRepository,
} from '../contexts/import/infrastructure/in-memory.repositories.js';
import { createDefaultIntakeRegistry } from '../contexts/import/infrastructure/intake.adapters.js';
import {
  registerOpsRoutes,
  type OpsRoutesDeps,
} from '../contexts/ops/presentation/ops.routes.js';
import { InMemoryMetricsRegistry } from '../contexts/ops/domain/metrics.js';
import {
  InMemoryLogRepository,
  InMemorySnapshotRepository,
} from '../contexts/ops/infrastructure/in-memory.repositories.js';
import { createOptionalSnapshotSource } from '../contexts/ops/application/snapshot-sources.js';


export interface OperationalRoutesDeps {
  catalogDeps: CatalogRoutesDeps;
  complianceDeps: ComplianceRoutesDeps;
  /** در صورت حضور، keifi روی Postgres (Kysely) اجرا می‌شود. */
  db?: Kysely<Database>;
}

export function registerOperationalRoutes(app: FastifyInstance, deps: OperationalRoutesDeps): void {
  const { catalogDeps, complianceDeps, db } = deps;

  const keifiDeps: KeifiRoutesDeps = {
    templateRepository: db !== undefined
      ? new KyselyTradeTemplateRepository(db) : new InMemoryTradeTemplateRepository(),
    tradeRepository: db !== undefined
      ? new KyselyTradeRepository(db) : new InMemoryTradeRepository(),
    deliveryRepository: db !== undefined
      ? new KyselyDeliveryRepository(db) : new InMemoryDeliveryRepository(),
    posTransactionRepository: db !== undefined
      ? new KyselyPosTransactionRepository(db) : new InMemoryPosTransactionRepository(),
    repairOrderRepository: db !== undefined
      ? new KyselyRepairOrderRepository(db) : new InMemoryRepairOrderRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerKeifiRoutes(app, keifiDeps);

  const importDeps: ImportRoutesDeps = {
    batchRepository: new InMemoryImportBatchRepository(),
    mappingRepository: new InMemoryImportMappingRepository(),
    skuRepository: new InMemorySkuRepository(),
    designRepository: new InMemoryDesignRepository(),
    familyRepository: new InMemoryFamilyRepository(),
    categoryRepository: new InMemoryCategoryRepository(),
    idGenerator: uuidGenerator,
    clock: systemClock,
    parseIntake: (content, mime, filename) =>
      createDefaultIntakeRegistry().parseIntake(content, mime, filename),
  };
  registerImportRoutes(app, importDeps);

  const opsDeps: OpsRoutesDeps = {
    metricsRegistry: new InMemoryMetricsRegistry(),
    logRepository: new InMemoryLogRepository(),
    snapshotRepository: new InMemorySnapshotRepository(),
    sources: [
      createOptionalSnapshotSource('catalog.brands', catalogDeps.brandRepository),
      createOptionalSnapshotSource('catalog.categories', catalogDeps.categoryRepository),
      createOptionalSnapshotSource('catalog.families', catalogDeps.familyRepository),
      createOptionalSnapshotSource('catalog.designs', catalogDeps.designRepository),
      createOptionalSnapshotSource('catalog.skus', catalogDeps.skuRepository),
      createOptionalSnapshotSource('catalog.variants', catalogDeps.variantRepository),
      createOptionalSnapshotSource('keifi.templates', keifiDeps.templateRepository),
      createOptionalSnapshotSource('keifi.trades', keifiDeps.tradeRepository),
      createOptionalSnapshotSource('keifi.deliveries', keifiDeps.deliveryRepository),
      createOptionalSnapshotSource('keifi.pos_transactions', keifiDeps.posTransactionRepository),
      createOptionalSnapshotSource('keifi.repair_orders', keifiDeps.repairOrderRepository),
      createOptionalSnapshotSource('import.batches', importDeps.batchRepository),
      createOptionalSnapshotSource('compliance.rulebooks', complianceDeps.rulebookRepository),
      createOptionalSnapshotSource('compliance.invoices', complianceDeps.invoiceRepository),
    ].filter((source): source is NonNullable<typeof source> => source !== null),
    startedAt: new Date(),
    idGenerator: () => uuidGenerator.generate(),
    clock: () => systemClock.now(),
  };
  registerOpsRoutes(app, opsDeps);
}
