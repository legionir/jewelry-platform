/**
 * Consumer Orders context — دامنهٔ سفارش مصرف‌کننده.
 *
 * چرخهٔ وضعیت: pending_payment → paid → fulfilled؛ و pending_payment → cancelled.
 * هر گذار فقط از وضعیت مجاز و با اعتبارسنجی کامل انجام می‌شود؛ محاسبهٔ مبلغ
 * کل با BigInt (عدد صحیح ریال) است و هیچ فلوتینگ‌پوینتی در کار نیست.
 */

import { OrderError } from './errors.js';

export const CONSUMER_ORDER_STATUSES = ['pending_payment', 'paid', 'fulfilled', 'cancelled'] as const;
export type ConsumerOrderStatus = (typeof CONSUMER_ORDER_STATUSES)[number];

export const ORDER_PAYMENT_METHODS = ['gateway', 'wallet'] as const;
export type OrderPaymentMethod = (typeof ORDER_PAYMENT_METHODS)[number];

const AMOUNT_RE = /^(?:0|[1-9]\d*)$/;
const MAX_ITEMS = 100;
const MAX_QUANTITY = 10_000;

/** یک قلم سفارش (اسنپ‌شات نام و قیمت هنگام ثبت). */
export interface ConsumerOrderItem {
  skuId: string | null;
  name: string;
  unitPriceRial: string;
  quantity: number;
  lineTotalRial: string;
}

/** سفارش مصرف‌کننده. */
export interface ConsumerOrder {
  id: string;
  organizationId: string;
  consumerId: string;
  number: string;
  sellerOrgId: string;
  status: ConsumerOrderStatus;
  items: readonly ConsumerOrderItem[];
  totalRial: string;
  note: string;
  paymentMethod: OrderPaymentMethod | null;
  paymentRef: string | null;
  paidAt: string | null;
  fulfilledAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
}

/** ورودی قلم سفارش در درخواست ثبت. */
export interface OrderItemInput {
  skuId?: string;
  name: string;
  unitPriceRial: string;
  quantity: number;
}

/** ورودی ثبت سفارش. */
export interface PlaceOrderInput {
  id: string;
  organizationId: string;
  consumerId: string;
  number: string;
  sellerOrgId: string;
  items: readonly OrderItemInput[];
  note?: string;
  createdAt?: string;
}

function parseAmount(value: string, field: string): bigint {
  if (typeof value !== 'string' || !AMOUNT_RE.test(value)) {
    throw new OrderError('INVALID_ORDER_AMOUNT', `مبلغ «${field}» باید عدد صحیح ریالی نامنفی باشد.`);
  }
  return BigInt(value);
}

function nonEmpty(value: unknown, code: string, label: string, max: number): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > max) {
    throw new OrderError(code, `${label} نامعتبر است.`);
  }
  return value.trim();
}

/** ساخت سفارش جدید در وضعیت pending_payment (بدون side-effect). */
export function placeOrder(input: PlaceOrderInput): ConsumerOrder {
  const organizationId = nonEmpty(input.organizationId, 'INVALID_ORDER_ORG', 'سازمان', 128);
  const consumerId = nonEmpty(input.consumerId, 'INVALID_ORDER_CONSUMER', 'مصرف‌کننده', 128);
  const number = nonEmpty(input.number, 'INVALID_ORDER_NUMBER', 'شمارهٔ سفارش', 64);
  const sellerOrgId = nonEmpty(input.sellerOrgId, 'INVALID_ORDER_SELLER', 'فروشنده', 64);
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > MAX_ITEMS) {
    throw new OrderError('INVALID_ORDER_ITEMS', 'سفارش باید بین ۱ تا ۱۰۰ قلم داشته باشد.');
  }
  let total = 0n;
  const items: ConsumerOrderItem[] = input.items.map((item) => {
    const name = nonEmpty(item.name, 'INVALID_ORDER_ITEM', 'نام قلم', 200);
    const unit = parseAmount(item.unitPriceRial, 'unitPriceRial');
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY) {
      throw new OrderError('INVALID_ORDER_QUANTITY', 'تعداد هر قلم باید بین ۱ تا ۱۰۰۰۰ باشد.');
    }
    const lineTotal = unit * BigInt(item.quantity);
    total += lineTotal;
    return {
      skuId: item.skuId !== undefined && item.skuId.trim().length > 0 ? item.skuId.trim() : null,
      name,
      unitPriceRial: unit.toString(),
      quantity: item.quantity,
      lineTotalRial: lineTotal.toString(),
    };
  });
  if (total <= 0n) {
    throw new OrderError('INVALID_ORDER_TOTAL', 'مبلغ کل سفارش باید بزرگ‌تر از صفر باشد.');
  }
  const createdAt = input.createdAt ?? new Date().toISOString();
  return {
    id: input.id,
    organizationId,
    consumerId,
    number,
    sellerOrgId,
    status: 'pending_payment',
    items,
    totalRial: total.toString(),
    note: input.note?.trim() ?? '',
    paymentMethod: null,
    paymentRef: null,
    paidAt: null,
    fulfilledAt: null,
    cancelledAt: null,
    cancelReason: null,
    createdAt,
    updatedAt: createdAt,
  };
}

function assertTransition(order: ConsumerOrder, allowedFrom: readonly ConsumerOrderStatus[], code: string, message: string): void {
  if (!allowedFrom.includes(order.status)) {
    throw new OrderError(code, message, 409);
  }
}

/** ورودی ثبت پرداخت. */
export interface PayOrderInput {
  method: string;
  paymentRef?: string;
  paidAt?: string;
}

/** پرداخت سفارش: pending_payment → paid. */
export function markPaid(order: ConsumerOrder, input: PayOrderInput): ConsumerOrder {
  assertTransition(order, ['pending_payment'], 'ORDER_NOT_PAYABLE', 'فقط سفارش در انتظار پرداخت قابل پرداخت است.');
  if (!(ORDER_PAYMENT_METHODS as readonly string[]).includes(input.method)) {
    throw new OrderError('INVALID_PAYMENT_METHOD', 'روش پرداخت نامعتبر است.');
  }
  const method = input.method as OrderPaymentMethod;
  let paymentRef: string;
  if (method === 'gateway') {
    paymentRef = nonEmpty(input.paymentRef, 'PAYMENT_REF_REQUIRED', 'کد پیگیری درگاه', 128);
  } else {
    paymentRef = nonEmpty(input.paymentRef ?? `wallet:${order.consumerId}`, 'PAYMENT_REF_REQUIRED', 'کد پیگیری پرداخت', 128);
  }
  const at = input.paidAt ?? new Date().toISOString();
  return { ...order, status: 'paid', paymentMethod: method, paymentRef, paidAt: at, updatedAt: at };
}

/** تأیید دریافت توسط مصرف‌کننده: paid → fulfilled. */
export function confirmFulfilled(order: ConsumerOrder, at?: string): ConsumerOrder {
  assertTransition(order, ['paid'], 'ORDER_NOT_FULFILLABLE', 'فقط سفارش پرداخت‌شده قابل تحویل/تأیید دریافت است.');
  const timestamp = at ?? new Date().toISOString();
  return { ...order, status: 'fulfilled', fulfilledAt: timestamp, updatedAt: timestamp };
}

/** لغو سفارش پرداخت‌نشده: pending_payment → cancelled. */
export function cancelOrder(order: ConsumerOrder, reason?: string, at?: string): ConsumerOrder {
  assertTransition(order, ['pending_payment'], 'ORDER_NOT_CANCELLABLE', 'فقط سفارش در انتظار پرداخت قابل لغو است.');
  const timestamp = at ?? new Date().toISOString();
  const why = reason?.trim();
  return {
    ...order,
    status: 'cancelled',
    cancelledAt: timestamp,
    cancelReason: why !== undefined && why.length > 0 ? why : null,
    updatedAt: timestamp,
  };
}
