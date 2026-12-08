/**
 * Sales — queryهای فهرست و انتقال وضعیت محموله.
 */

import { transitionShipmentStatus, type SalesShipmentStatus } from '../domain/sales-shipment.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { Clock, ListShipmentsOptions, ShipmentRepository } from './ports.js';

/** فهرست محموله‌های سازمان. */
export async function listShipments(
  deps: { shipmentRepository: ShipmentRepository },
  input: { organizationId: string } & ListShipmentsOptions,
) {
  return deps.shipmentRepository.listByOrganization(input.organizationId, {
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.buyerOrganizationId === undefined ? {} : { buyerOrganizationId: input.buyerOrganizationId }),
    ...(input.salesOrderId === undefined ? {} : { salesOrderId: input.salesOrderId }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}

/** انتقال وضعیت محموله. */
export async function transitionShipmentUseCase(
  deps: { shipmentRepository: ShipmentRepository; clock: Clock },
  input: { organizationId: string; shipmentId: string; to: SalesShipmentStatus; reason?: string | null },
) {
  const found = await deps.shipmentRepository.findById(input.organizationId, input.shipmentId);
  if (found === null) {
    throw new DocumentNotFoundError('SalesShipment', input.shipmentId);
  }
  const updated = transitionShipmentStatus(found, input.to, {
    changedAt: deps.clock.now(),
    reason: input.reason ?? null,
  });
  return deps.shipmentRepository.save(updated);
}
