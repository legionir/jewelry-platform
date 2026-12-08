/**
 * Sales — ثبت مرجوعی فروش متصل به محموله.
 */

import { createSalesReturn } from '../domain/sales-return.js';
import { compareMoney } from '../domain/money.js';
import { DocumentNotFoundError, InvalidDocumentStateError } from '../domain/errors.js';
import type { Clock, IdGenerator, ReturnRepository, ShipmentRepository } from './ports.js';

/** وابستگی‌ها. */
export interface RecordSalesReturnDeps {
  shipmentRepository: ShipmentRepository;
  returnRepository: ReturnRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی مرجوعی. */
export interface RecordSalesReturnInput {
  organizationId: string;
  shipmentId: string;
  code: string;
  lines: readonly { lineId: string; quantity: string }[];
  reason: string;
}

/** ثبت مرجوعی با کنترل سقف ارسال. */
export async function recordSalesReturnUseCase(
  deps: RecordSalesReturnDeps,
  input: RecordSalesReturnInput,
) {
  const shipment = await deps.shipmentRepository.findById(input.organizationId, input.shipmentId);
  if (shipment === null) {
    throw new DocumentNotFoundError('SalesShipment', input.shipmentId);
  }
  for (const l of input.lines) {
    const shipLine = shipment.lines.find((s) => s.lineId === l.lineId);
    if (shipLine === undefined) {
      throw new InvalidDocumentStateError(`خط ${l.lineId} در محموله یافت نشد.`);
    }
    const already = await deps.returnRepository.sumReturnedByLine(input.organizationId, input.shipmentId, l.lineId);
    if (compareMoney(already, shipLine.shippedQuantity) >= 0) {
      throw new InvalidDocumentStateError(`خط ${l.lineId} قبلاً کامل مرجوع شده است.`);
    }
  }
  const ret = createSalesReturn({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    shipment,
    code: input.code,
    lines: input.lines,
    reason: input.reason,
    now: deps.clock.now(),
  });
  return deps.returnRepository.create(ret);
}
