/**
 * Procurement — use case «ساخت درخواست تغییر (ChangeRequest)» روی سفارش خرید.
 *
 * تغییر قیمت/خطوط فقط برای سفارش‌های ثبت‌شده (submitted) یا بالاتر مجاز است؛
 * برای draft مستقیماً سند قابل ویرایش است.
 */

import { createChangeRequest, type ChangeRequest } from '../domain/change-request.js';
import { DocumentNotFoundError, InvalidDocumentStateError } from '../domain/errors.js';
import type { Clock, ChangeRequestRepository, IdGenerator, PurchaseOrderRepository } from './ports.js';

/** وابستگی‌های use case ساخت درخواست تغییر. */
export interface CreateChangeRequestDeps {
  changeRequestRepository: ChangeRequestRepository;
  purchaseOrderRepository: PurchaseOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ساخت درخواست تغییر. */
export interface CreateChangeRequestInput {
  organizationId: string;
  purchaseOrderId: string;
  reason: string;
  lines: {
    skuId: string;
    quantity: string;
    unitPriceRial: string;
  }[];
}

/** ساخت درخواست تغییر در وضعیت pending. */
export async function createChangeRequestUseCase(
  deps: CreateChangeRequestDeps,
  input: CreateChangeRequestInput,
): Promise<ChangeRequest> {
  const order = await deps.purchaseOrderRepository.findById(input.organizationId, input.purchaseOrderId);
  if (order === null) {
    throw new DocumentNotFoundError('PurchaseOrder', input.purchaseOrderId);
  }
  if (order.status === 'draft') {
    throw new InvalidDocumentStateError('سفارش خرید در وضعیت draft مستقیم ویرایش می‌شود و تغییردخواست ندارد.');
  }
  const changeRequest = createChangeRequest({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    purchaseOrderId: input.purchaseOrderId,
    reason: input.reason,
    lines: input.lines.map((line) => ({
      lineId: deps.idGenerator.generate(),
      skuId: line.skuId,
      quantity: line.quantity,
      unitPriceRial: line.unitPriceRial,
    })),
    createdAt: deps.clock.now(),
  });
  return deps.changeRequestRepository.create(changeRequest);
}
