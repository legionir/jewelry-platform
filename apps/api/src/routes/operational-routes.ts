/**
 * @jip/api — ثبت routeهای عملیاتی: کیفی، ورود داده (import)، ops.
 * برای رعایت سقف ۶۰۰ خط (ADR-020) از routes/index.ts جدا شده است.
 */

import type { FastifyInstance } from 'fastify';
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
import { createSnapshotSource } from '../contexts/ops/application/snapshot-sources.js';


export interface OperationalRoutesDeps {
  catalogDeps: CatalogRoutesDeps;
  complianceDeps: ComplianceRoutesDeps;
}

export function registerOperationalRoutes(app: FastifyInstance, deps: OperationalRoutesDeps): void {
  const { catalogDeps, complianceDeps } = deps;

  const keifiDeps: KeifiRoutesDeps = {
    templateRepository: new InMemoryTradeTemplateRepository(),
    tradeRepository: new InMemoryTradeRepository(),
    deliveryRepository: new InMemoryDeliveryRepository(),
    posTransactionRepository: new InMemoryPosTransactionRepository(),
    repairOrderRepository: new InMemoryRepairOrderRepository(),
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
      createSnapshotSource('catalog.brands', catalogDeps.brandRepository),
      createSnapshotSource('catalog.categories', catalogDeps.categoryRepository),
      createSnapshotSource('catalog.families', catalogDeps.familyRepository),
      createSnapshotSource('catalog.designs', catalogDeps.designRepository),
      createSnapshotSource('catalog.skus', catalogDeps.skuRepository),
      createSnapshotSource('catalog.variants', catalogDeps.variantRepository),
      createSnapshotSource('keifi.templates', keifiDeps.templateRepository),
      createSnapshotSource('keifi.trades', keifiDeps.tradeRepository),
      createSnapshotSource('keifi.deliveries', keifiDeps.deliveryRepository),
      createSnapshotSource('keifi.pos_transactions', keifiDeps.posTransactionRepository),
      createSnapshotSource('keifi.repair_orders', keifiDeps.repairOrderRepository),
      createSnapshotSource('import.batches', importDeps.batchRepository),
      createSnapshotSource('compliance.rulebooks', complianceDeps.rulebookRepository),
      createSnapshotSource('compliance.invoices', complianceDeps.invoiceRepository),
    ],
    startedAt: new Date(),
    idGenerator: () => uuidGenerator.generate(),
    clock: () => systemClock.now(),
  };
  registerOpsRoutes(app, opsDeps);
}
