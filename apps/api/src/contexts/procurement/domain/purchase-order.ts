/**
 * Procurement context — موجودیت سفارش خرید (PurchaseOrder).
 *
 * سفارش خرید توسط خریدار ساخته می‌شود (اغلب از روی یک نقل‌قول پذیرفته‌شده).
 * قیمت هر خط در لحظهٔ ساخت snapshot می‌شود؛ تغییر قیمت master بعداً سند را
 * تغییر نمی‌دهد. وضعیت‌ها:
 * draft → submitted → accepted → in_progress → fulfilled → closed
 * و شاخه‌های rejected | cancelled در وضعیت‌های مجاز.
 */

import {
  DocumentNotFoundError,
  EmptyLinesError,
  InvalidDocumentStateError,
  InvalidStatusTransitionError,
  ReasonRequiredError,
} from './errors.js';
import {
  assertNonNegativeMoney,
  assertPositiveMoney,
  formatScaledMoney,
  multiplyMoney,
  parseScaledMoney,
  sumMoney,
} from './money.js';

/** وضعیت‌های مجاز سفارش خرید. */
export type PurchaseOrderStatus =
  | 'draft'
  | 'submitted'
  | 'accepted'
  | 'in_progress'
  | 'fulfilled'
  | 'closed'
  | 'rejected'
  | 'cancelled';

/** یک خط سفارش خرید (قیمت snapshot). */
export interface PurchaseOrderLine {
  readonly lineId: string;
  readonly skuId: string;
  readonly quantity: string;
  readonly unitPriceRial: string;
  readonly totalRial: string;
}

/** یک رسید دریافت جزئی/کامل برای سفارش خرید (قیمت snapshot در زمان رسید). */
export interface PurchaseOrderReceipt {
  readonly receiptId: string;
  readonly lineId: string;
  readonly skuId: string;
  readonly quantity: string;
  readonly unitPriceRial: string;
  readonly totalRial: string;
  readonly receivedAt: Date;
  readonly notes: string | null;
  /** برای مرجوعی: شناسه رسید اصلی؛ برای رسید عادی null. */
  readonly sourceReceiptId?: string | null;
}

/** موجودیت سفارش خرید. */
export interface PurchaseOrder {
  readonly id: string;
  readonly organizationId: string;
  readonly supplierOrganizationId: string;
  readonly code: string;
  readonly status: PurchaseOrderStatus;
  readonly sourceQuotationId: string | null;
  readonly sourceRfqId: string | null;
  readonly expectedDeliveryDate: Date | null;
  readonly notes: string | null;
  readonly lines: readonly PurchaseOrderLine[];
  readonly totalRial: string;
  /** مقدار کل دریافت‌شده (جمع رسیدها) — برای محاسبه باقی‌مانده دریافت. */
  readonly receivedQuantity: string;
  /** مقدار کل مرجوع‌شده (جمع مرجوعی‌ها) — برای محاسبه باقی‌مانده مرجوعی. */
  readonly returnedQuantity: string;
  readonly receipts: readonly PurchaseOrderReceipt[];
  readonly version: number;
  readonly createdAt: Date;
  readonly submittedAt: Date | null;
  readonly acceptedAt: Date | null;
  readonly closedAt: Date | null;
  readonly rejectReason: string | null;
  readonly cancelReason: string | null;
}

/** ورودی ساخت سفارش خرید. */
export interface CreatePurchaseOrderInput {
  readonly id: string;
  readonly organizationId: string;
  readonly supplierOrganizationId: string;
  readonly code: string;
  readonly sourceQuotationId: string | null | undefined;
  readonly sourceRfqId: string | null | undefined;
  readonly expectedDeliveryDate?: Date | null;
  readonly notes?: string | null;
  readonly lines: readonly {
    readonly lineId: string;
    readonly skuId: string;
    readonly quantity: string;
    readonly unitPriceRial: string;
  }[];
  readonly createdAt: Date;
}

/** وضعیت‌های مجاز برای انتقال از هر وضعیت. */
const ALLOWED_TRANSITIONS: Readonly<Record<PurchaseOrderStatus, readonly PurchaseOrderStatus[]>> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['accepted', 'rejected', 'cancelled'],
  accepted: ['in_progress', 'cancelled'],
  in_progress: ['fulfilled', 'cancelled'],
  fulfilled: ['closed'],
  closed: [],
  rejected: [],
  cancelled: [],
};

/** ساخت سفارش خرید در وضعیت draft با snapshot قیمت. */
export function createPurchaseOrder(input: CreatePurchaseOrderInput): PurchaseOrder {
  if (input.lines.length === 0) {
    throw new EmptyLinesError('PurchaseOrder');
  }
  const lines: PurchaseOrderLine[] = input.lines.map((line) => {
    assertPositiveMoney(line.quantity, 'quantity');
    const unitPrice = assertNonNegativeMoney(line.unitPriceRial, 'unitPriceRial');
    const total = multiplyMoney(line.quantity, unitPrice);
    return {
      lineId: line.lineId,
      skuId: line.skuId,
      quantity: assertPositiveMoney(line.quantity, 'quantity'),
      unitPriceRial: unitPrice,
      totalRial: total,
    };
  });
  return {
    id: input.id,
    organizationId: input.organizationId,
    supplierOrganizationId: input.supplierOrganizationId,
    code: input.code,
    status: 'draft',
    sourceQuotationId: input.sourceQuotationId ?? null,
    sourceRfqId: input.sourceRfqId ?? null,
    expectedDeliveryDate: input.expectedDeliveryDate ?? null,
    notes: input.notes ?? null,
    lines,
    totalRial: sumMoney(lines.map((l) => l.totalRial)),
    receivedQuantity: '0',
    returnedQuantity: '0',
    receipts: [],
    version: 1,
    createdAt: input.createdAt,
    submittedAt: null,
    acceptedAt: null,
    closedAt: null,
    rejectReason: null,
    cancelReason: null,
  };
}

/** انتقال وضعیت سفارش خرید با اعتبارسنجی و ثبت زمان/دلیل. */
export function transitionPurchaseOrderStatus(
  order: PurchaseOrder,
  to: PurchaseOrderStatus,
  options: { changedAt: Date; reason?: string | null },
): PurchaseOrder {
  if (order.status === to) {
    throw new InvalidStatusTransitionError('PurchaseOrder', order.status, to);
  }
  if (!ALLOWED_TRANSITIONS[order.status].includes(to)) {
    throw new InvalidStatusTransitionError('PurchaseOrder', order.status, to);
  }
  const reasonRequired = to === 'rejected' || to === 'cancelled';
  if (reasonRequired && (options.reason == null || options.reason.trim() === '')) {
    throw new ReasonRequiredError(to === 'rejected' ? 'رد سفارش خرید' : 'انصراف سفارش خرید');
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

/** بازسازی سفارش خرید با خطوط/قیمت جدید (پس از تأیید ChangeRequest) و افزایش version. */
export function applyPurchaseOrderLines(
  order: PurchaseOrder,
  lines: readonly {
    readonly lineId: string;
    readonly skuId: string;
    readonly quantity: string;
    readonly unitPriceRial: string;
  }[],
): PurchaseOrder {
  if (lines.length === 0) {
    throw new EmptyLinesError('PurchaseOrder');
  }
  const mapped: PurchaseOrderLine[] = lines.map((line) => {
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

/** ثبت رسید دریافت (جزئی/کامل) برای یک خط سفارش خرید. قیمت در زمان رسید snapshot می‌شود. */
export function recordReceipt(
  order: PurchaseOrder,
  input: {
    readonly receiptId: string;
    readonly lineId: string;
    readonly quantity: string;
    readonly unitPriceRial: string;
    readonly receivedAt: Date;
    readonly notes?: string | null;
  },
): PurchaseOrder {
  const line = order.lines.find((l) => l.lineId === input.lineId);
  if (line === undefined) {
    throw new DocumentNotFoundError('PurchaseOrderLine', input.lineId);
  }
  assertPositiveMoney(input.quantity, 'quantity');
  const unitPrice = assertNonNegativeMoney(input.unitPriceRial, 'unitPriceRial');
  const total = multiplyMoney(input.quantity, unitPrice);
  const receipt: PurchaseOrderReceipt = {
    receiptId: input.receiptId,
    lineId: input.lineId,
    skuId: line.skuId,
    quantity: input.quantity,
    unitPriceRial: unitPrice,
    totalRial: total,
    receivedAt: input.receivedAt,
    notes: input.notes ?? null,
    sourceReceiptId: null,
  };
  const receivedScaled = parseScaledMoney(order.receivedQuantity, 'receivedQuantity');
  const qtyScaled = parseScaledMoney(input.quantity, 'quantity');
  return {
    ...order,
    receipts: [...order.receipts, receipt],
    receivedQuantity: formatScaledMoney(receivedScaled + qtyScaled),
    version: order.version + 1,
  };
}

/** ثبت مرجوعی کالا برای یک خط سفارش خرید (مرجع به رسید قبلی). مقدار مرجوعی نمی‌تواند از باقی‌مانده دریافت‌شده بگذرد. */
export function recordReturn(
  order: PurchaseOrder,
  input: {
    readonly returnId: string;
    readonly receiptId: string;
    readonly lineId: string;
    readonly quantity: string;
    readonly unitPriceRial: string;
    readonly returnedAt: Date;
    readonly notes?: string | null;
  },
): PurchaseOrder {
  const receipt = order.receipts.find((r) => r.receiptId === input.receiptId);
  if (receipt === undefined) {
    throw new DocumentNotFoundError('PurchaseOrderReceipt', input.receiptId);
  }
  if (receipt.lineId !== input.lineId) {
    throw new InvalidDocumentStateError('رسید مرجع متعلق به خط سفارش درخواستی نیست.');
  }
  assertPositiveMoney(input.quantity, 'quantity');
  const unitPrice = assertNonNegativeMoney(input.unitPriceRial, 'unitPriceRial');
  const total = multiplyMoney(input.quantity, unitPrice);
  const returnedScaled = parseScaledMoney(order.returnedQuantity, 'returnedQuantity');
  const qtyScaled = parseScaledMoney(input.quantity, 'quantity');
  const receiptScaled = parseScaledMoney(receipt.quantity, 'quantity');
  const alreadyReturnedForReceipt = order.receipts
    .filter((r) => r.sourceReceiptId === input.receiptId)
    .reduce((acc, r) => acc + parseScaledMoney(r.quantity, 'quantity'), 0n);
  if (alreadyReturnedForReceipt + qtyScaled > receiptScaled) {
    throw new InvalidDocumentStateError('مقدار مرجوعی نمی‌تواند از مقدار دریافت‌شده در رسید مرجع بیشتر باشد.');
  }
  const returnReceipt: PurchaseOrderReceipt = {
    receiptId: input.returnId,
    lineId: input.lineId,
    skuId: receipt.skuId,
    quantity: input.quantity,
    unitPriceRial: unitPrice,
    totalRial: total,
    receivedAt: input.returnedAt,
    notes: input.notes ?? null,
    sourceReceiptId: input.receiptId,
  };
  return {
    ...order,
    receipts: [...order.receipts, returnReceipt],
    returnedQuantity: formatScaledMoney(returnedScaled + qtyScaled),
    version: order.version + 1,
  };
}
