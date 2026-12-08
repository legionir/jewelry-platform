/**
 * Procurement — use case «تصمیم دربارهٔ درخواست تغییر» (approve/reject).
 *
 * در صورت تأیید، خطوط جدید روی سفارش خرید اعمال و version آن افزایش می‌یابد.
 */

import { applyPurchaseOrderLines, type PurchaseOrder } from '../domain/purchase-order.js';
import { applySalesOrderLines } from '../domain/sales-order.js';
import { transitionChangeRequestStatus, type ChangeRequest } from '../domain/change-request.js';
import { DocumentNotFoundError, InvalidDocumentStateError } from '../domain/errors.js';
import type { Clock, ChangeRequestRepository, PurchaseOrderRepository, SalesOrderRepository } from './ports.js';

/** وابستگی‌های use case تصمیم دربارهٔ درخواست تغییر. */
export interface DecideChangeRequestDeps {
  changeRequestRepository: ChangeRequestRepository;
  purchaseOrderRepository: PurchaseOrderRepository;
  salesOrderRepository?: SalesOrderRepository;
  clock: Clock;
}

/** ورودی use case تصمیم دربارهٔ درخواست تغییر. */
export interface DecideChangeRequestInput {
  organizationId: string;
  changeRequestId: string;
  approve: boolean;
  note?: string | null;
}

/** تصمیم دربارهٔ درخواست تغییر. */
export async function decideChangeRequestUseCase(
  deps: DecideChangeRequestDeps,
  input: DecideChangeRequestInput,
): Promise<{ changeRequest: ChangeRequest; purchaseOrder: PurchaseOrder }> {
  const changeRequest = await deps.changeRequestRepository.findById(input.organizationId, input.changeRequestId);
  if (changeRequest === null) {
    throw new DocumentNotFoundError('ChangeRequest', input.changeRequestId);
  }
  if (changeRequest.status !== 'pending') {
    throw new InvalidDocumentStateError('فقط درخواست تغییر در وضعیت pending قابل تصمیم است.');
  }

  const target = input.approve ? 'approved' : 'rejected';
  const updatedChangeRequest = transitionChangeRequestStatus(changeRequest, target, {
    decidedAt: deps.clock.now(),
    note: input.note ?? null,
  });
  await deps.changeRequestRepository.save(updatedChangeRequest);

  if (!input.approve) {
    const unchangedOrder = await deps.purchaseOrderRepository.findById(input.organizationId, changeRequest.purchaseOrderId);
    if (unchangedOrder === null) {
      throw new DocumentNotFoundError('PurchaseOrder', changeRequest.purchaseOrderId);
    }
    return { changeRequest: updatedChangeRequest, purchaseOrder: unchangedOrder };
  }

  const order = await deps.purchaseOrderRepository.findById(input.organizationId, changeRequest.purchaseOrderId);
  if (order === null) {
    throw new DocumentNotFoundError('PurchaseOrder', changeRequest.purchaseOrderId);
  }
  const updatedOrder = applyPurchaseOrderLines(order, changeRequest.lines);
  const savedOrder = await deps.purchaseOrderRepository.save(updatedOrder);

  if (deps.salesOrderRepository !== undefined) {
    const mirror = await deps.salesOrderRepository.findBySourcePurchaseOrderId(
      savedOrder.supplierOrganizationId,
      savedOrder.id,
    );
    if (mirror !== null) {
      const updatedMirror = applySalesOrderLines(mirror, changeRequest.lines);
      await deps.salesOrderRepository.save(updatedMirror);
    }
  }
  return { changeRequest: updatedChangeRequest, purchaseOrder: savedOrder };
}
