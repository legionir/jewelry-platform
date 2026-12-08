import { ProductionError } from './errors.js';
import { assertPositiveDecimal } from './decimal.js';

export type QcDisposition = 'accepted' | 'rejected';

export interface ProductionQcRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly workOrderId: string;
  readonly quantity: string;
  readonly disposition: QcDisposition;
  readonly notes: string | null;
  readonly inspectedBy: string;
  readonly inspectedAt: Date;
}

export interface FinishedGoodsReceipt {
  readonly id: string;
  readonly organizationId: string;
  readonly workOrderId: string;
  readonly qcRecordId: string;
  readonly quantity: string;
  readonly postedBy: string;
  readonly postedAt: Date;
  readonly idempotencyKey: string | null;
}

export function createProductionQcRecord(input: ProductionQcRecord): ProductionQcRecord {
  if (!input.organizationId.trim() || !input.workOrderId.trim() || !input.inspectedBy.trim()) {
    throw new ProductionError('INVALID_QC_RECORD', 'QC organization, work order, and inspector are required.', 422);
  }
  return { ...input, quantity: assertPositiveDecimal(input.quantity, 'quantity') };
}

export function createFinishedGoodsReceipt(input: {
  id: string;
  organizationId: string;
  workOrderId: string;
  qcRecord: ProductionQcRecord;
  quantity: string;
  postedBy: string;
  postedAt: Date;
  idempotencyKey?: string | null;
}): FinishedGoodsReceipt {
  const quantity = assertPositiveDecimal(input.quantity, 'quantity');
  if (input.qcRecord.organizationId !== input.organizationId || input.qcRecord.workOrderId !== input.workOrderId) {
    throw new ProductionError('QC_RECORD_NOT_FOUND', 'Accepted QC record for this work order was not found.', 404);
  }
  if (input.qcRecord.disposition !== 'accepted') {
    throw new ProductionError('QC_NOT_ACCEPTED', 'Finished goods can only be received after accepted QC.', 409);
  }
  if (quantity !== input.qcRecord.quantity) {
    throw new ProductionError('QC_QUANTITY_MISMATCH', 'Receipt quantity must match accepted QC quantity.', 409);
  }
  if (!input.postedBy.trim()) {
    throw new ProductionError('INVALID_FINISHED_GOODS_RECEIPT', 'Poster is required.', 422);
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    workOrderId: input.workOrderId,
    qcRecordId: input.qcRecord.id,
    quantity,
    postedBy: input.postedBy,
    postedAt: input.postedAt,
    idempotencyKey: input.idempotencyKey ?? null,
  };
}
