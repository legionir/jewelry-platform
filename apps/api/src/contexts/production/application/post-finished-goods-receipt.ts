/**
 * Production — use case «ثبت رسید کالای نهایی».
 *
 * قاعده: رسید فقط پس از QC پذیرش‌شده ایجاد می‌شود؛ QC ردشده هرگز رسید نمی‌سازد.
 * دفتر رسیدها append-only و tenant-scoped است. هر رسید می‌تواند یک
 * idempotencyKey اختیاری داشته باشد تا بازفراخوانی (retry) همان درخواست،
 * ردیف تکراری نسازد.
 */

import {
  createFinishedGoodsReceipt,
  type FinishedGoodsReceipt,
} from '../domain/qc.js';
import { QcRecordNotFoundError } from '../domain/errors.js';
import type { Clock, FinishedGoodsReceiptRepository, IdGenerator, QcRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case ثبت رسید کالای نهایی. */
export interface PostFinishedGoodsReceiptDeps extends RecordProductionAuditDeps {
  qcRepository: QcRepository;
  finishedGoodsReceiptRepository: FinishedGoodsReceiptRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ثبت رسید کالای نهایی. */
export interface PostFinishedGoodsReceiptInput {
  organizationId: string;
  workOrderId: string;
  qcRecordId: string;
  postedBy: string;
  idempotencyKey?: string | null;
  actorId: string;
}

/** ثبت رسید کالای نهایی و بازگرداندن آن. */
export async function postFinishedGoodsReceiptUseCase(
  deps: PostFinishedGoodsReceiptDeps,
  input: PostFinishedGoodsReceiptInput,
): Promise<FinishedGoodsReceipt> {
  // idempotency: کلید یکسان برای همین tenant همان رسید قبلی را برمی‌گرداند.
  if (input.idempotencyKey) {
    const existing = await deps.finishedGoodsReceiptRepository.findByIdempotencyKey(
      input.organizationId,
      input.idempotencyKey,
    );
    if (existing !== null) {
      return existing;
    }
  }

  const qcRecord = await deps.qcRepository.findById(input.organizationId, input.qcRecordId);
  if (qcRecord === null) {
    throw new QcRecordNotFoundError(input.qcRecordId);
  }

  const receipt = createFinishedGoodsReceipt({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    workOrderId: input.workOrderId,
    qcRecord,
    quantity: qcRecord.quantity,
    postedBy: input.postedBy,
    postedAt: deps.clock.now(),
    idempotencyKey: input.idempotencyKey ?? null,
  });

  await deps.finishedGoodsReceiptRepository.append(receipt);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'work_order.finished_goods_received',
    entityType: 'work_order',
    entityId: input.workOrderId,
    actorId: input.actorId,
    details: { qcRecordId: qcRecord.id, receiptId: receipt.id, quantity: receipt.quantity },
  });
  return receipt;
}
