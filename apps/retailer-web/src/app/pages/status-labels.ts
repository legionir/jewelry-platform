/** برچسب‌ها و لحن‌های وضعیت صفحات خرده‌فروش (POS، تعمیر/ساخت، خرید). */

export type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

export const POS_TYPE_LABEL: Record<string, string> = {
  sale: 'فروش',
  return: 'مرجوعی',
  conversion: 'تبدیل',
};

export function posTypeVariant(type: string): StatusVariant {
  switch (type) {
    case 'sale':
      return 'success';
    case 'return':
      return 'danger';
    case 'conversion':
      return 'info';
    default:
      return 'info';
  }
}

export const REPAIR_STATUS_LABEL: Record<string, string> = {
  received: 'پذیرش‌شده',
  in_progress: 'در تعمیر',
  ready: 'آماده تحویل',
  delivered: 'تحویل‌شده',
  cancelled: 'لغوشده',
};

export function repairStatusVariant(status: string): StatusVariant {
  switch (status) {
    case 'received':
      return 'info';
    case 'in_progress':
      return 'warning';
    case 'ready':
      return 'info';
    case 'delivered':
      return 'success';
    case 'cancelled':
      return 'danger';
    default:
      return 'info';
  }
}

/** گام‌های گردش وضعیت سفارش تعمیر/ساخت (هم‌راستا با REPAIR_TRANSITIONS بک‌اند). */
export const REPAIR_TRANSITION_OPTIONS = [
  { value: 'in_progress', label: 'در تعمیر' },
  { value: 'ready', label: 'آماده تحویل' },
  { value: 'delivered', label: 'تحویل‌شده' },
  { value: 'cancelled', label: 'لغو' },
];

export const REPAIR_FILTER_OPTIONS = [
  { value: '', label: 'همه' },
  ...Object.entries(REPAIR_STATUS_LABEL).map(([value, label]) => ({ value, label })),
];

export const PURCHASE_STATUS_LABEL: Record<string, string> = {
  draft: 'ثبت‌شده',
  submitted: 'ارسال‌شده',
  accepted: 'تأییدشده',
  in_progress: 'در جریان',
  fulfilled: 'تکمیل‌شده',
  closed: 'بسته‌شده',
  rejected: 'ردشده',
  cancelled: 'لغوشده',
};

export function purchaseStatusVariant(status: string): StatusVariant {
  switch (status) {
    case 'fulfilled':
      return 'success';
    case 'closed':
      return 'success';
    case 'accepted':
      return 'info';
    case 'in_progress':
      return 'warning';
    case 'submitted':
      return 'info';
    case 'draft':
      return 'info';
    case 'rejected':
    case 'cancelled':
      return 'danger';
    default:
      return 'info';
  }
}

export const CUSTOM_STATUS_LABEL: Record<string, string> = {
  received: 'ثبت‌شده',
  in_progress: 'در ساخت',
  ready: 'آماده تحویل',
  delivered: 'تحویل‌شده',
  cancelled: 'لغوشده',
};

export function customStatusVariant(status: string): StatusVariant {
  switch (status) {
    case 'received':
      return 'info';
    case 'in_progress':
      return 'warning';
    case 'ready':
      return 'info';
    case 'delivered':
      return 'success';
    case 'cancelled':
      return 'danger';
    default:
      return 'info';
  }
}

/** انتقال‌های مجاز وضعیت سفارش تعمیر/ساخت (هم‌راستا با REPAIR_TRANSITIONS بک‌اند). */
export const ORDER_ALLOWED_NEXT: Record<string, readonly string[]> = {
  received: ['in_progress', 'cancelled'],
  in_progress: ['ready', 'cancelled'],
  ready: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function nextTransitionOptions(
  status: string,
  labels: Record<string, string>,
): Array<{ value: string; label: string }> {
  const next = ORDER_ALLOWED_NEXT[status] ?? [];
  return next.map((value) => ({ value: value, label: labels[value] ?? value }));
}

export const CUSTOM_FILTER_OPTIONS = [
  { value: '', label: 'همه' },
  ...Object.entries(CUSTOM_STATUS_LABEL).map(([value, label]) => ({ value: value, label: label })),
];
