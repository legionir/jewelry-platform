/**
 * Procurement context — موجودیت سفارش فروش (SalesOrder).
 *
 * سند دوطرفه: هر بار خریدار یک سفارش خرید (PurchaseOrder) ایجاد می‌کند،
 * آینهٔ آن به‌صورت یک SalesOrder مستقل در دفتر فروشنده ساخته می‌شود. هر طرف
 * سند و دفتر مستقل خود را دارد؛ وضعیت‌ها مشترک‌اند ولی حساب‌های داخلی هیچ
 * طرفی برای طرف دیگر افشا نمی‌شود. قیمت هر خط snapshot شده و تغییر قیمت
 * master اسناد قبلی را تغییر نمی‌دهد.
 */

import {
  EmptyLinesError,
  InvalidStatusTransitionError,
  ReasonRequiredError,
} from './errors.js';
import { assertNonNegativeMoney, assertPositiveMoney, multiplyMoney, sumMoney } from './money.js';
import type { PurchaseOrder, PurchaseOrderLine } from './purchase-order.js';

/** وضعیت‌های مجاز سفارش فروش (مشترک با سفارش خرید). */
export type SalesOrderStatus =
  | 'draft'
  | 'submitted'
  | 'accepted'
  | 'in_progress'
  | 'fulfilled'
  | 'closed'
  | 'rejected'
  | 'cancelled';

/** یک خط سفارش فروش (قیمت snapshot). */
export interface SalesOrderLine {
  readonly lineId: string;
  readonly skuId: string;
  readonly quantity: string;
  readonly unitPriceRial: string;
  readonly totalRial: string;
}

/** موجودیت سفارش فروش (دفتر فروشنده). */
export interface SalesOrder {
  readonly id: string;
  /** سازمان مالک سند: فروشنده (تأمین‌کننده). */
  readonly organizationId: string;
  /** سازمان طرف مقابل: خریدار. */
  readonly buyerOrganizationId: string;
  readonly code: string;
  readonly status: SalesOrderStatus;
  /** ارجاع به سند خریدار (سند مبدأ آینه). */
  readonly sourcePurchaseOrderId: string;
  readonly sourceQuotationId: string | null;
  readonly sourceRfqId: string | null;
  readonly expectedDeliveryDate: Date | null;
  readonly notes: string | null;
  readonly lines: readonly SalesOrderLine[];
  readonly totalRial: string;
  readonly version: number;
  readonly createdAt: Date;
  readonly submittedAt: Date | null;
  readonly acceptedAt: Date | null;
  readonly closedAt: Date | null;
  readonly rejectReason: string | null;
  readonly cancelReason: string | null;
}

/** وضعیت‌های مجاز برای انتقال از هر وضعیت (همان جدول مشترک سفارش خرید). */
const ALLOWED_TRANSITIONS: Readonly<Record<SalesOrderStatus, readonly SalesOrderStatus[]>> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['accepted', 'rejected', 'cancelled'],
  accepted: ['in_progress', 'cancelled'],
  in_progress: ['fulfilled', 'cancelled'],
  fulfilled: ['closed'],
  closed: [],
  rejected: [],
  cancelled: [],
};

/** ساخت آینهٔ سفارش فروش در دفتر فروشنده از روی سفارش خرید خریدار. */
export function createSalesOrderFromPurchaseOrder(
  purchaseOrder: PurchaseOrder,
  id: string,
): SalesOrder {
  return {
    id,
    organizationId: purchaseOrder.supplierOrganizationId,
    buyerOrganizationId: purchaseOrder.organizationId,
    code: purchaseOrder.code,
    status: purchaseOrder.status as SalesOrderStatus,
    sourcePurchaseOrderId: purchaseOrder.id,
    sourceQuotationId: purchaseOrder.sourceQuotationId,
    sourceRfqId: purchaseOrder.sourceRfqId,
    expectedDeliveryDate: purchaseOrder.expectedDeliveryDate,
    notes: purchaseOrder.notes,
    lines: purchaseOrder.lines.map(
      (line: PurchaseOrderLine): SalesOrderLine => ({
        lineId: line.lineId,
        skuId: line.skuId,
        quantity: line.quantity,
        unitPriceRial: line.unitPriceRial,
        totalRial: line.totalRial,
      }),
    ),
    totalRial: purchaseOrder.totalRial,
    version: purchaseOrder.version,
    createdAt: purchaseOrder.createdAt,
    submittedAt: purchaseOrder.submittedAt,
    acceptedAt: purchaseOrder.acceptedAt,
    closedAt: purchaseOrder.closedAt,
    rejectReason: purchaseOrder.rejectReason,
    cancelReason: purchaseOrder.cancelReason,
  };
}

/** انتقال وضعیت سفارش فروش با اعتبارسنجی و ثبت زمان/دلیل. */
export function transitionSalesOrderStatus(
  order: SalesOrder,
  to: SalesOrderStatus,
  options: { changedAt: Date; reason?: string | null },
): SalesOrder {
  if (order.status === to) {
    throw new InvalidStatusTransitionError('SalesOrder', order.status, to);
  }
  if (!ALLOWED_TRANSITIONS[order.status].includes(to)) {
    throw new InvalidStatusTransitionError('SalesOrder', order.status, to);
  }
  const reasonRequired = to === 'rejected' || to === 'cancelled';
  if (reasonRequired && (options.reason == null || options.reason.trim() === '')) {
    throw new ReasonRequiredError(to === 'rejected' ? 'رد سفارش فروش' : 'انصراف سفارش فروش');
  }
  return {
    ...order,
    status: to,
    submittedAt: to === 'submitted' ? options.changedAt : order.submittedAt,
    acceptedAt: to === 'accepted' ? options.changedAt : order.acceptedAt,
    closedAt: to === 'closed' ? options.changedAt : order.closedAt,
    rejectReason: to === 'rejected' ? options.reason ?? null : order.rejectReason,
    cancelReason: to === 'cancelled' ? options.reason ?? null : order.cancelReason,
  };
}

/** بازسازی خطوط سفارش فروش (همگام‌سازی با ChangeRequest سفارش خرید) و افزایش version. */
export function applySalesOrderLines(
  order: SalesOrder,
  lines: readonly {
    readonly lineId: string;
    readonly skuId: string;
    readonly quantity: string;
    readonly unitPriceRial: string;
  }[],
): SalesOrder {
  if (lines.length === 0) {
    throw new EmptyLinesError('SalesOrder');
  }
  const mapped: SalesOrderLine[] = lines.map((line) => {
    assertPositiveMoney(line.quantity, 'quantity');
    const unitPrice = assertNonNegativeMoney(line.unitPriceRial, 'unitPriceRial');
    return {
      lineId: line.lineId,
      skuId: line.skuId,
      quantity: assertPositiveMoney(line.quantity, 'quantity'),
      unitPriceRial: unitPrice,
      totalRial: multiplyMoney(line.quantity, unitPrice),
    };
  });
  return {
    ...order,
    lines: mapped,
    totalRial: sumMoney(mapped.map((l) => l.totalRial)),
    version: order.version + 1,
  };
}
