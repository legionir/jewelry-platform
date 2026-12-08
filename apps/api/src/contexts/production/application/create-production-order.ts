/**
 * Production — use case «ساخت دستور تولید».
 *
 * دستور تولید همیشه در وضعیت draft ساخته می‌شود؛ انتشار مرحلهٔ جداگانه‌ای است
 * که BOM و routing معتبر را snapshot می‌کند.
 */

import {
  createProductionOrder,
  type ProductionOrder,
  type ProductionPriority,
} from '../domain/production-order.js';
import { DuplicateProductionOrderCodeError } from '../domain/errors.js';
import type { Clock, IdGenerator, ProductionOrderRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case ساخت دستور تولید. */
export interface CreateProductionOrderDeps extends RecordProductionAuditDeps {
  productionOrderRepository: ProductionOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ساخت دستور تولید. */
export interface CreateProductionOrderInput {
  organizationId: string;
  code: string;
  productId: string;
  quantity: string;
  requestedDate: Date;
  promisedDate?: Date | null;
  priority?: ProductionPriority;
  notes?: string | null;
  actorId: string;
}

/** ساخت دستور تولید در وضعیت draft و ثبت audit. */
export async function createProductionOrderUseCase(
  deps: CreateProductionOrderDeps,
  input: CreateProductionOrderInput,
): Promise<ProductionOrder> {
  const existing = await deps.productionOrderRepository.findByCode(input.organizationId, input.code);
  if (existing !== null) {
    throw new DuplicateProductionOrderCodeError(input.code);
  }

  const order = createProductionOrder({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    productId: input.productId,
    quantity: input.quantity,
    requestedDate: input.requestedDate,
    promisedDate: input.promisedDate ?? null,
    priority: input.priority ?? 'normal',
    notes: input.notes ?? null,
    createdAt: deps.clock.now(),
  });

  const saved = await deps.productionOrderRepository.create(order);

  await recordProductionAudit(deps, {
    organizationId: saved.organizationId,
    action: 'production_order.created',
    entityType: 'production_order',
    entityId: saved.id,
    actorId: input.actorId,
    details: {
      code: saved.code,
      productId: saved.productId,
      quantity: saved.quantity,
      priority: saved.priority,
    },
  });

  return saved;
}
