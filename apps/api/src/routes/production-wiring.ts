/**
 * سیم‌کشی وابستگی‌های context تولید: در حضور `db` ریپوهای Kysely، وگرنه in-memory.
 */
import type { Database } from '@jip/database';
import type { ProductionRoutesDeps } from '../contexts/production/presentation/production.routes.js';
import type { ProductionCostRoutesDeps } from '../contexts/production/presentation/production-cost.routes.js';
import { InMemoryProductionCostRepository } from '../contexts/production/infrastructure/in-memory.repositories.js';
import { KyselyProductionCostRepository } from '../contexts/production/infrastructure/costing.kysely.js';
import {
  InMemoryBomRepository,
  InMemoryFinishedGoodsReceiptRepository,
  InMemoryJobTicketRepository,
  InMemoryKarigarRepository,
  InMemoryMaterialTransactionRepository,
  InMemoryProductionAuditRepository,
  InMemoryProductionOrderRepository,
  InMemoryQcRepository,
  InMemoryRoutingRepository,
  InMemoryWorkOrderRepository,
} from '../contexts/production/infrastructure/in-memory.repositories.js';
import {
  KyselyBomRepository,
  KyselyFinishedGoodsReceiptRepository,
  KyselyJobTicketRepository,
  KyselyKarigarRepository,
  KyselyMaterialTransactionRepository,
  KyselyProductionAuditRepository,
  KyselyProductionOrderRepository,
  KyselyQcRepository,
  KyselyRoutingRepository,
  KyselyWorkOrderRepository,
} from '../contexts/production/infrastructure/kysely.repositories.js';
import { systemClock, uuidGenerator } from '../contexts/production/application/ports.js';

export function buildProductionDeps(db: import('kysely').Kysely<Database> | undefined): ProductionRoutesDeps {
  return {
    productionOrderRepository: db !== undefined
      ? new KyselyProductionOrderRepository(db) : new InMemoryProductionOrderRepository(),
    bomRepository: db !== undefined ? new KyselyBomRepository(db) : new InMemoryBomRepository(),
    routingRepository: db !== undefined ? new KyselyRoutingRepository(db) : new InMemoryRoutingRepository(),
    productionAuditRepository: db !== undefined
      ? new KyselyProductionAuditRepository(db) : new InMemoryProductionAuditRepository(),
    karigarRepository: db !== undefined ? new KyselyKarigarRepository(db) : new InMemoryKarigarRepository(),
    workOrderRepository: db !== undefined ? new KyselyWorkOrderRepository(db) : new InMemoryWorkOrderRepository(),
    jobTicketRepository: db !== undefined ? new KyselyJobTicketRepository(db) : new InMemoryJobTicketRepository(),
    materialTransactionRepository: db !== undefined
      ? new KyselyMaterialTransactionRepository(db) : new InMemoryMaterialTransactionRepository(),
    qcRepository: db !== undefined ? new KyselyQcRepository(db) : new InMemoryQcRepository(),
    finishedGoodsReceiptRepository: db !== undefined
      ? new KyselyFinishedGoodsReceiptRepository(db) : new InMemoryFinishedGoodsReceiptRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
}


export function buildProductionCostDeps(db: import('kysely').Kysely<Database> | undefined): ProductionCostRoutesDeps {
  return {
    productionOrderRepository: db !== undefined
      ? new KyselyProductionOrderRepository(db) : new InMemoryProductionOrderRepository(),
    productionCostRepository: db !== undefined
      ? new KyselyProductionCostRepository(db) : new InMemoryProductionCostRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
}
