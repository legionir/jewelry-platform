/**
 * Sales — ثبت محموله فروش (ارسال جزئی/کامل) در دفتر فروشنده.
 */

import { createSalesShipment } from '../domain/sales-shipment.js';
import { DocumentNotFoundError, DuplicateDocumentCodeError } from '../domain/errors.js';
import type { Clock, IdGenerator, ShipmentRepository } from './ports.js';

/** وابستگی‌ها. */
export interface RecordShipmentDeps {
  shipmentRepository: ShipmentRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی ثبت محموله. */
export interface RecordShipmentInput {
  organizationId: string;
  buyerOrganizationId: string;
  salesOrderId: string;
  sourcePurchaseOrderId: string;
  code: string;
  lines: readonly { lineId: string; skuId: string; orderedQuantity: string; shippedQuantity: string; unitPriceRial: string }[];
}

/** ثبت محموله جدید. */
export async function recordShipmentUseCase(
  deps: RecordShipmentDeps,
  input: RecordShipmentInput,
): Promise<import('../domain/sales-shipment.js').SalesShipment> {
  const dup = await deps.shipmentRepository.findByCode(input.organizationId, input.code);
  if (dup !== null) {
    throw new DuplicateDocumentCodeError('SalesShipment', input.code);
  }
  const shipment = createSalesShipment({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    buyerOrganizationId: input.buyerOrganizationId,
    salesOrderId: input.salesOrderId,
    sourcePurchaseOrderId: input.sourcePurchaseOrderId,
    code: input.code,
    lines: input.lines,
    now: deps.clock.now(),
  });
  return deps.shipmentRepository.create(shipment);
}

/** ورودی دریافت محموله. */
export interface GetShipmentInput {
  organizationId: string;
  shipmentId: string;
}

/** دریافت یک محموله. */
export async function getShipment(
  deps: { shipmentRepository: ShipmentRepository },
  input: GetShipmentInput,
) {
  const found = await deps.shipmentRepository.findById(input.organizationId, input.shipmentId);
  if (found === null) {
    throw new DocumentNotFoundError('SalesShipment', input.shipmentId);
  }
  return found;
}
