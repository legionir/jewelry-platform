/**
 * Procurement — use case «ثبت مرجوعی کالا» روی سفارش خرید.
 *
 * مرجع به یک رسید قبلی است؛ مقدار مرجوعی نمی‌تواند از مقدار دریافت‌شده در آن رسید بگذرد.
 */

import { recordReturn, type PurchaseOrder } from '../domain/purchase-order.js';
import { DocumentNotFoundError } from '../domain/errors.js';
import type { Clock, PurchaseOrderRepository } from './ports.js';

/** وابستگی‌های use case ثبت مرجوعی. */
export interface RecordReturnDeps {
  purchaseOrderRepository: PurchaseOrderRepository;
  clock: Clock;
}

/** ورودی use case ثبت مرجوعی. */
export interface RecordReturnInput {
  organizationId: string;
  purchaseOrderId: string;
  receiptId: string;
  lineId: string;
  quantity: string;
  unitPriceRial: string;
  returnedAt?: Date | null;
  notes?: string | null;
}

/** ثبت مرجوعی کالا برای یک خط سفارش خرید و افزایش version. */
export async function recordReturnUseCase(
  deps: RecordReturnDeps,
  input: RecordReturnInput,
): Promise<PurchaseOrder> {
  const order = await deps.purchaseOrderRepository.findById(
    input.organizationId,
    input.purchaseOrderId,
  );
  if (order === null) {
    throw new DocumentNotFoundError('PurchaseOrder', input.purchaseOrderId);
  }
  const updatedOrder = recordReturn(order, {
    returnId: `return-${deps.clock.now().getTime()}-${input.receiptId}`,
    receiptId: input.receiptId,
    lineId: input.lineId,
    quantity: input.quantity,
    unitPriceRial: input.unitPriceRial,
    returnedAt: input.returnedAt ?? deps.clock.now(),
    notes: input.notes ?? null,
  });
  return deps.purchaseOrderRepository.save(updatedOrder);
}
