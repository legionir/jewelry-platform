/** برچسب‌ها، لحن‌ها و انتقال‌های مجاز وضعیت صفحات بنکدار (هم‌راستا با بک‌اند). */

export type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

export const RFQ_STATUS_LABEL: Record<string, string> = {
  draft: 'پیش‌نویس',
  submitted: 'ارسال‌شده',
  closed: 'بسته‌شده',
  cancelled: 'لغوشده',
};

export function rfqStatusVariant(status: string): StatusVariant {
  switch (status) {
    case 'submitted':
      return 'info';
    case 'closed':
      return 'success';
    case 'cancelled':
      return 'danger';
    case 'draft':
    default:
      return 'warning';
  }
}

export const QUOTATION_STATUS_LABEL: Record<string, string> = {
  draft: 'پیش‌نویس',
  issued: 'ارسال‌شده',
  accepted: 'پذیرفته‌شده',
  rejected: 'ردشده',
  expired: 'منقضی',
};

export function quotationStatusVariant(status: string): StatusVariant {
  switch (status) {
    case 'accepted':
      return 'success';
    case 'rejected':
      return 'danger';
    case 'expired':
      return 'warning';
    case 'issued':
    case 'draft':
    default:
      return 'info';
  }
}

/** وضعیت سفارش‌های خرید (مشترک با گردش وضعیت بک‌اند). */
export const PURCHASE_ORDER_STATUS_LABEL: Record<string, string> = {
  draft: 'ثبت‌شده',
  submitted: 'ارسال‌شده',
  accepted: 'تأییدشده',
  in_progress: 'ناقص',
  fulfilled: 'تکمیل‌شده',
  closed: 'بسته‌شده',
  rejected: 'ردشده',
  cancelled: 'لغوشده',
};

export function purchaseOrderStatusVariant(status: string): StatusVariant {
  switch (status) {
    case 'fulfilled':
    case 'closed':
      return 'success';
    case 'accepted':
    case 'submitted':
      return 'info';
    case 'in_progress':
      return 'warning';
    case 'rejected':
    case 'cancelled':
      return 'danger';
    case 'draft':
    default:
      return 'info';
  }
}

/** وضعیت سفارش‌های فروش (آینهٔ سفارش خرید). */
export const SALES_ORDER_STATUS_LABEL: Record<string, string> = {
  draft: 'ثبت‌شده',
  submitted: 'ارسال‌شده',
  accepted: 'تأییدشده',
  in_progress: 'در جریان',
  fulfilled: 'تکمیل‌شده',
  closed: 'بسته‌شده',
  rejected: 'ردشده',
  cancelled: 'لغوشده',
  processing: 'در جریان',
};

export function salesOrderStatusVariant(status: string): StatusVariant {
  switch (status) {
    case 'fulfilled':
    case 'closed':
      return 'success';
    case 'accepted':
      return 'info';
    case 'in_progress':
    case 'processing':
    case 'submitted':
      return 'warning';
    case 'rejected':
    case 'cancelled':
      return 'danger';
    case 'draft':
    default:
      return 'info';
  }
}

/** وضعیت محموله‌های فروش. */
export const SHIPMENT_STATUS_LABEL: Record<string, string> = {
  draft: 'آماده ارسال',
  shipped: 'ارسال‌شده',
  in_transit: 'ارسال‌شده',
  partially_delivered: 'تحویل جزئی',
  delivered: 'تحویل‌شده',
  disputed: 'مرجوعی',
  closed: 'بسته‌شده',
  cancelled: 'لغوشده',
};

export function shipmentStatusVariant(status: string): StatusVariant {
  switch (status) {
    case 'delivered':
    case 'closed':
      return 'success';
    case 'partially_delivered':
      return 'warning';
    case 'disputed':
    case 'cancelled':
      return 'danger';
    case 'shipped':
    case 'in_transit':
      return 'info';
    case 'draft':
    default:
      return 'info';
  }
}

/** انتقال‌های مجاز سفارش خرید/فروش (مطابق ALLOWED_TRANSITIONS بک‌اند). */
export const ORDER_ALLOWED_NEXT: Record<string, readonly string[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['accepted', 'rejected', 'cancelled'],
  accepted: ['in_progress', 'cancelled'],
  in_progress: ['fulfilled', 'cancelled'],
  fulfilled: ['closed'],
  closed: [],
  rejected: [],
  cancelled: [],
};

/** انتقال‌های مجاز محموله (مطابق ALLOWED_TRANSITIONS بک‌اند). */
export const SHIPMENT_ALLOWED_NEXT: Record<string, readonly string[]> = {
  draft: ['shipped', 'cancelled'],
  shipped: ['partially_delivered', 'delivered', 'disputed', 'cancelled'],
  partially_delivered: ['delivered', 'disputed', 'closed'],
  delivered: ['closed', 'disputed'],
  disputed: ['delivered', 'partially_delivered', 'closed'],
  closed: [],
  cancelled: [],
};

export function nextOptionsFor(
  status: string,
  allowed: Record<string, readonly string[]>,
  labels: Record<string, string>,
): Array<{ value: string; label: string }> {
  const next = allowed[status] ?? [];
  return next.map((value) => ({ value: value, label: labels[value] ?? value }));
}
