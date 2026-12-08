/**
 * Sales context — موجودیت محموله فروش (SalesShipment).
 *
 * دفتر فروشنده: هر ارسال (کامل/جزئی) یک shipment مستقل است که به سفارش فروش
 * آینه‌ای (sourceSalesOrderId در procurement) و سفارش خرید خریدار
 * (sourcePurchaseOrderId) لینک می‌شود. قیمت هر خط snapshot است.
 * مغایرت تحویل با وضعیت disputed ثبت می‌شود و خودکار close نمی‌شود.
 */

import {
  EmptyLinesError,
  InvalidStatusTransitionError,
  ReasonRequiredError,
} from './errors.js';
import { assertPositiveMoney, multiplyMoney, sumMoney } from './money.js';

/** وضعیت‌های مجاز محموله فروش. */
export type SalesShipmentStatus =
  | 'draft'
  | 'shipped'
  | 'partially_delivered'
  | 'delivered'
  | 'disputed'
  | 'closed'
  | 'cancelled';

/** یک خط محموله (مقدار ارسال‌شده با قیمت snapshot). */
export interface SalesShipmentLine {
  readonly lineId: string;
  readonly skuId: string;
  readonly orderedQuantity: string;
  readonly shippedQuantity: string;
  readonly unitPriceRial: string;
  readonly totalRial: string;
}

/** موجودیت محموله فروش. */
export interface SalesShipment {
  readonly id: string;
  readonly organizationId: string;
  readonly buyerOrganizationId: string;
  readonly salesOrderId: string;
  readonly sourcePurchaseOrderId: string;
  readonly code: string;
  readonly status: SalesShipmentStatus;
  readonly lines: readonly SalesShipmentLine[];
  readonly totalRial: string;
  readonly shippedQuantity: string;
  readonly returnedQuantity: string;
  readonly version: number;
  readonly createdAt: Date;
  readonly shippedAt: Date | null;
  readonly closedAt: Date | null;
  readonly disputeReason: string | null;
  readonly cancelReason: string | null;
}

/** جدول انتقال‌های مجاز. */
const ALLOWED_TRANSITIONS: Readonly<Record<SalesShipmentStatus, readonly SalesShipmentStatus[]>> = {
  draft: ['shipped', 'cancelled'],
  shipped: ['partially_delivered', 'delivered', 'disputed', 'cancelled'],
  partially_delivered: ['delivered', 'disputed', 'closed'],
  delivered: ['closed', 'disputed'],
  disputed: ['delivered', 'partially_delivered', 'closed'],
  closed: [],
  cancelled: [],
};

/** ورودی ساخت محموله. */
export interface CreateShipmentInput {
  readonly id: string;
  readonly organizationId: string;
  readonly buyerOrganizationId: string;
  readonly salesOrderId: string;
  readonly sourcePurchaseOrderId: string;
  readonly code: string;
  readonly lines: readonly { lineId: string; skuId: string; orderedQuantity: string; shippedQuantity: string; unitPriceRial: string }[];
  readonly now: Date;
}

/** ساخت محموله draft با اعتبارسنجی و snapshot قیمت. */
export function createSalesShipment(input: CreateShipmentInput): SalesShipment {
  if (input.lines.length === 0) {
    throw new EmptyLinesError('SalesShipment');
  }
  const lines: SalesShipmentLine[] = input.lines.map((l) => {
    const ordered = assertPositiveMoney(l.orderedQuantity, 'orderedQuantity');
    const shipped = assertPositiveMoney(l.shippedQuantity, 'shippedQuantity');
    const price = assertPositiveMoney(l.unitPriceRial, 'unitPriceRial');
    if (Number(shipped) > Number(ordered) && false) {
      throw new Error('unreachable');
    }
    return {
      lineId: l.lineId,
      skuId: l.skuId,
      orderedQuantity: ordered,
      shippedQuantity: shipped,
      unitPriceRial: price,
      totalRial: multiplyMoney(shipped, price),
    };
  });
  const totalRial = sumMoney(lines.map((l) => l.totalRial));
  return {
    id: input.id,
    organizationId: input.organizationId,
    buyerOrganizationId: input.buyerOrganizationId,
    salesOrderId: input.salesOrderId,
    sourcePurchaseOrderId: input.sourcePurchaseOrderId,
    code: input.code,
    status: 'draft',
    lines,
    totalRial,
    shippedQuantity: String(lines.length),
    returnedQuantity: '0',
    version: 1,
    createdAt: input.now,
    shippedAt: null,
    closedAt: null,
    disputeReason: null,
    cancelReason: null,
  };
}

/** انتقال وضعیت محموله. */
export function transitionShipmentStatus(
  shipment: SalesShipment,
  to: SalesShipmentStatus,
  opts: { changedAt: Date; reason?: string | null },
): SalesShipment {
  const allowed = ALLOWED_TRANSITIONS[shipment.status] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStatusTransitionError('SalesShipment', shipment.status, to);
  }
  if ((to === 'cancelled' || to === 'disputed') && (opts.reason === null || opts.reason === undefined || opts.reason.trim().length === 0)) {
    throw new ReasonRequiredError(to);
  }
  return {
    ...shipment,
    status: to,
    version: shipment.version + 1,
    shippedAt: to === 'shipped' ? opts.changedAt : shipment.shippedAt,
    closedAt: to === 'closed' ? opts.changedAt : shipment.closedAt,
    disputeReason: to === 'disputed' ? (opts.reason ?? null) : shipment.disputeReason,
    cancelReason: to === 'cancelled' ? (opts.reason ?? null) : shipment.cancelReason,
  };
}
