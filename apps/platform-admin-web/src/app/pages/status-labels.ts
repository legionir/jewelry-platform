/** نگاشت وضعیت‌ها به برچسب فارسی و لحن Badge DS برای صفحات مدیریت پلتفرم. */

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info';

export interface StatusMeta {
  label: string;
  tone: BadgeTone;
}

const SUBSCRIPTION_STATUS: Record<string, StatusMeta> = {
  trial: { label: 'آزمایشی', tone: 'info' },
  active: { label: 'فعال', tone: 'success' },
  past_due: { label: 'سررسید گذشته', tone: 'danger' },
  grace: { label: 'مهلت پرداخت', tone: 'warning' },
  suspended: { label: 'معلق', tone: 'warning' },
  canceled: { label: 'لغو شده', tone: 'danger' },
  expired: { label: 'منقضی', tone: 'danger' },
};

const INVOICE_STATUS: Record<string, StatusMeta> = {
  draft: { label: 'پیش‌نویس', tone: 'info' },
  issued: { label: 'صادرشده', tone: 'warning' },
  paid: { label: 'پرداخت‌شده', tone: 'success' },
  void: { label: 'لغوشده', tone: 'danger' },
  overdue: { label: 'معوق', tone: 'danger' },
};

const TICKET_STATUS: Record<string, StatusMeta> = {
  open: { label: 'باز', tone: 'warning' },
  'in-progress': { label: 'در بررسی', tone: 'info' },
  in_progress: { label: 'در بررسی', tone: 'info' },
  resolved: { label: 'بسته', tone: 'success' },
};

const TICKET_PRIORITY: Record<string, StatusMeta> = {
  low: { label: 'کم', tone: 'info' },
  normal: { label: 'عادی', tone: 'info' },
  high: { label: 'فوری', tone: 'danger' },
};

const PROVIDER_STATUS: Record<string, StatusMeta> = {
  healthy: { label: 'فعال', tone: 'success' },
  up: { label: 'فعال', tone: 'success' },
  degraded: { label: 'کاهش کیفیت', tone: 'warning' },
  down: { label: 'قطع', tone: 'danger' },
  unknown: { label: 'نامشخص', tone: 'info' },
};

const TENANT_STATUS: Record<string, StatusMeta> = {
  active: { label: 'فعال', tone: 'success' },
  suspended: { label: 'معلق', tone: 'warning' },
  inactive: { label: 'غیرفعال', tone: 'danger' },
};

const AUDIT_ACTIONS: Record<string, string> = {
  'tenant.sync': 'همگام‌سازی مستاجر',
  'tenant.synced': 'همگام‌سازی مستاجر',
  'tenant.suspend': 'تعلیق مستاجر',
  'tenant.suspended': 'تعلیق مستاجر',
  'tenant.reactivate': 'فعال‌سازی مستاجر',
  'tenant.reactivated': 'فعال‌سازی مستاجر',
  'plan.created': 'ایجاد پلن',
  'plan.create': 'ایجاد پلن',
  'plan.updated': 'ویرایش پلن',
  'plan.update': 'ویرایش پلن',
  'support.open': 'ایجاد تیکت',
  'support.opened': 'ایجاد تیکت',
  'support.note': 'پاسخ به تیکت',
  'support.noted': 'پاسخ به تیکت',
  'support.resolve': 'بستن تیکت',
  'support.resolved': 'بستن تیکت',
  'provider.status': 'تغییر وضعیت ارائه‌دهنده',
  'provider.probe': 'بررسی ارائه‌دهنده',
  'invoice.void': 'ابطال فاکتور',
  'invoice.voided': 'ابطال فاکتور',
};

const SUBSCRIPTION_EVENTS: Record<string, string> = {
  PAYMENT_SUCCEEDED: 'پرداخت موفق',
  PAYMENT_FAILED: 'پرداخت ناموفق',
  TRIAL_ENDED: 'پایان دوره آزمایشی',
  GRACE_ENDED: 'پایان مهلت پرداخت',
  PERIOD_RENEWED: 'تمدید دوره',
  CANCEL_REQUESTED: 'درخواست لغو',
  REACTIVATE_REQUESTED: 'فعال‌سازی مجدد',
};

function lookup(map: Record<string, StatusMeta>, value: string): StatusMeta {
  return map[value] ?? { label: value, tone: 'info' };
}

export function subscriptionStatus(status: string): StatusMeta {
  return lookup(SUBSCRIPTION_STATUS, status);
}

export function invoiceStatus(status: string): StatusMeta {
  return lookup(INVOICE_STATUS, status);
}

export function ticketStatus(status: string): StatusMeta {
  return lookup(TICKET_STATUS, status);
}

export function ticketPriority(priority: string): StatusMeta {
  return lookup(TICKET_PRIORITY, priority);
}

export function providerStatus(status: string): StatusMeta {
  return lookup(PROVIDER_STATUS, status);
}

export function tenantStatus(status: string): StatusMeta {
  return lookup(TENANT_STATUS, status);
}

export function auditActionLabel(action: string): string {
  return AUDIT_ACTIONS[action] ?? action;
}

export function subscriptionEventLabel(event: string): string {
  return SUBSCRIPTION_EVENTS[event] ?? event;
}

export function billingCycleLabel(cycle: string): string {
  return cycle === 'yearly' ? 'سالانه' : 'ماهانه';
}

export function planStatusMeta(isActive: boolean): StatusMeta {
  return isActive ? { label: 'فعال', tone: 'success' } : { label: 'غیرفعال', tone: 'danger' };
}
