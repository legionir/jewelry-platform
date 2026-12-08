/**
 * Procurement — use case «ثبت رسید دریافت (جزئی/کامل)» روی سفارش خرید.
 *
 * قیمت در زمان رسید snapshot می‌شود؛ تغییر قیمت master بعداً این سند را تغییر نمی‌دهد.
 */

import { recordReceipt, type PurchaseOrder } from '../domain/purchase-order.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { Clock, PurchaseOrderRepository } from './ports.js';

/** وابستگی‌های use case ثبت رسید دریافت. */
export interface RecordReceiptDeps {
  purchaseOrderRepository: PurchaseOrderRepository;
  clock: Clock;
}

/** ورودی use case ثبت رسید دریافت. */
export interface RecordReceiptInput {
  organizationId: string;
  purchaseOrderId: string;
  lineId: string;
  quantity: string;
  unitPriceRial: string;
  receivedAt?: Date | null;
  notes?: string | null;
}

/** ثبت رسید دریافت برای یک خط سفارش خرید و افزایش version. */
export async function recordReceiptUseCase(
  deps: RecordReceiptDeps,
  input: RecordReceiptInput,
): Promise<PurchaseOrder> {
  const order = await deps.purchaseOrderRepository.findById(
    input.organizationId,
    input.purchaseOrderId,
  );
  if (order === null) {
    throw new DocumentNotFoundError('PurchaseOrder', input.purchaseOrderId);
  }
  const updatedOrder = recordReceipt(order, {
    receiptId: `receipt-${deps.clock.now().getTime()}-${input.lineId}`,
    lineId: input.lineId,
    quantity: input.quantity,
    unitPriceRial: input.unitPriceRial,
    receivedAt: input.receivedAt ?? deps.clock.now(),
    notes: input.notes ?? null,
  });
  return deps.purchaseOrderRepository.save(updatedOrder);
}
