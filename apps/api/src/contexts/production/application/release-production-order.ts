/**
 * Production — use case «انتشار دستور تولید».
 *
 * قاعده: انتشار فقط با BOM و routing معتبر (در تاریخ انتشار) مجاز است.
 * نسخه‌های انتخاب‌شده در سند snapshot می‌شوند؛ تغییر نسخهٔ master بعدی
 * روی این سفارش اثر ندارد.
 */

import {
  releaseProductionOrder,
  type ProductionOrder,
} from '../domain/production-order.js';
import {
  BomRequiredForReleaseError,
  ProductionOrderNotFoundError,
  RoutingRequiredForReleaseError,
} from '../domain/errors.js';
import { isBomEffectiveAt } from '../domain/bom.js';
import { isRoutingEffectiveAt } from '../domain/routing.js';
import type {
  BomRepository,
  Clock,
  IdGenerator,
  ProductionOrderRepository,
  RoutingRepository,
} from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case انتشار دستور تولید. */
export interface ReleaseProductionOrderDeps extends RecordProductionAuditDeps {
  productionOrderRepository: ProductionOrderRepository;
  bomRepository: BomRepository;
  routingRepository: RoutingRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case انتشار دستور تولید. */
export interface ReleaseProductionOrderInput {
  organizationId: string;
  productionOrderId: string;
  actorId: string;
  /** نسخهٔ BOM صریح؛ در صورت نبود، آخرین نسخهٔ معتبر انتخاب می‌شود. */
  bomVersionId?: string;
  /** نسخهٔ routing صریح؛ در صورت نبود، آخرین نسخهٔ معتبر انتخاب می‌شود. */
  routingVersionId?: string;
}

/** انتشار دستور تولید با snapshot نسخه‌های BOM و routing. */
export async function releaseProductionOrderUseCase(
  deps: ReleaseProductionOrderDeps,
  input: ReleaseProductionOrderInput,
): Promise<ProductionOrder> {
  const order = await deps.productionOrderRepository.findById(
    input.organizationId,
    input.productionOrderId,
  );
  if (order === null) {
    throw new ProductionOrderNotFoundError(input.productionOrderId);
  }

  const releasedAt = deps.clock.now();

  const bom =
    input.bomVersionId === undefined
      ? await deps.bomRepository.findLatestByProduct(input.organizationId, order.productId)
      : await deps.bomRepository.findById(input.organizationId, input.bomVersionId);
  if (bom === null || !isBomEffectiveAt(bom, releasedAt)) {
    throw new BomRequiredForReleaseError(order.productId);
  }

  const routing =
    input.routingVersionId === undefined
      ? await deps.routingRepository.findLatestByProduct(input.organizationId, order.productId)
      : await deps.routingRepository.findById(input.organizationId, input.routingVersionId);
  if (routing === null || !isRoutingEffectiveAt(routing, releasedAt)) {
    throw new RoutingRequiredForReleaseError(order.productId);
  }

  const released = releaseProductionOrder(order, {
    bomVersionId: bom.id,
    routingVersionId: routing.id,
    releasedAt,
  });
  const saved = await deps.productionOrderRepository.save(released);

  await recordProductionAudit(deps, {
    organizationId: saved.organizationId,
    action: 'production_order.released',
    entityType: 'production_order',
    entityId: saved.id,
    actorId: input.actorId,
    details: {
      bomVersionId: bom.id,
      bomVersion: bom.version,
      routingVersionId: routing.id,
      routingVersion: routing.version,
    },
  });

  return saved;
}
