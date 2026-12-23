/**
 * @jip/subscription-banner — منطق خالص وضعیت اشتراک و متن بنر.
 *
 * بدون وابستگی به Angular تا در تست‌ها و هر مصرف‌کننده‌ی دیگر قابل استفاده باشد.
 * آستانه‌ها: هشدار trial/پایان دوره تا ۷ روز مانده (SUBSCRIPTION_WARNING_DAYS).
 */

import { toPersianDigits } from '@jip/formatting';

/** وضعیت‌های شناخته‌شده‌ی اشتراک (آینه‌ی دامنه‌ی billing در API). */
export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'past_due'
  | 'grace'
  | 'suspended'
  | 'canceled'
  | 'expired';

/** خلاصه‌ی اشتراک همان‌گونه که از `GET /organizations/:id/subscription` می‌آید. */
export interface SubscriptionSnapshot {
  id: string;
  organizationId: string;
  planId: string;
  status: SubscriptionStatus | string;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  priceRial: number | null;
}

export type NoticeTone = 'warning' | 'danger' | 'info';

export type NoticeKind =
  | 'trial_ending'
  | 'trial_expired'
  | 'grace'
  | 'grace_expired'
  | 'period_ending'
  | 'period_expired'
  | 'cancel_at_period_end'
  | 'past_due'
  | 'inactive'
  | 'inactive_response';

export interface SubscriptionNotice {
  kind: NoticeKind;
  tone: NoticeTone;
  title: string;
  message: string;
  /** روزهای باقی‌مانده (گرد به بالا)؛ null اگر تاریخ مبنایی وجود نداشت. */
  daysLeft: number | null;
  /** برچسب دکمه‌ی اقدام؛ null یعنی بنر فقط اطلاع‌رسانی است. */
  ctaLabel: string | null;
}

/** آستانه‌ی هشدار (روز) برای پایان trial و پایان دوره‌ی جاری. */
export const SUBSCRIPTION_WARNING_DAYS = 7;

const CTA_RENEW = 'تمدید اشتراک';
const CTA_PAY = 'پرداخت و تمدید';

/** تبدیل ارقام لاتین رشته به فارسی. */
export function faDigits(value: string | number): string {
  return toPersianDigits(String(value));
}

/** فاصله‌ی روز تا یک تاریخ ISO (گرد به بالا)؛ null برای تاریخ نامعتبر/خالی. */
export function daysUntil(iso: string | null, now: Date): number | null {
  if (iso === null || iso === '') return null;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  return Math.ceil((at - now.getTime()) / 86_400_000);
}

/** آیا اشتراک در لحظه‌ی now دسترسی داده می‌دهد؟ (آینه‌ی hasPaidAccess در API) */
export function hasAccess(snapshot: SubscriptionSnapshot, now: Date): boolean {
  switch (snapshot.status) {
    case 'trial':
      return snapshot.trialEndsAt === null || Date.parse(snapshot.trialEndsAt) > now.getTime();
    case 'active':
      return (
        snapshot.currentPeriodEnd === null ||
        Date.parse(snapshot.currentPeriodEnd) > now.getTime()
      );
    case 'grace':
      return snapshot.graceEndsAt === null || Date.parse(snapshot.graceEndsAt) > now.getTime();
    default:
      return false;
  }
}

function daysPhrase(days: number): string {
  return faDigits(days) + ' روز';
}

/**
 * ارزیابی اشتراک و ساخت بنر. null یعنی نباید بنری نمایش داده شود
 * (اشتراک فعال و بی‌خطر، یا سازمان بدون اشتراک).
 */
export function evaluateSubscriptionNotice(
  snapshot: SubscriptionSnapshot | null,
  now: Date,
): SubscriptionNotice | null {
  if (snapshot === null) return null;

  switch (snapshot.status) {
    case 'trial': {
      const days = daysUntil(snapshot.trialEndsAt, now);
      if (days === null) return null;
      if (days <= 0) {
        return {
          kind: 'trial_expired',
          tone: 'danger',
          title: 'دوره آزمایشی به پایان رسید',
          message: 'برای ادامه ثبت داده در سامانه، اشتراک را تمدید کنید.',
          daysLeft: 0,
          ctaLabel: CTA_RENEW,
        };
      }
      if (days <= SUBSCRIPTION_WARNING_DAYS) {
        return {
          kind: 'trial_ending',
          tone: 'warning',
          title: 'دوره آزمایشی در شرف پایان است',
          message: `تا پایان دوره آزمایشی ${daysPhrase(days)} باقی مانده است.`,
          daysLeft: days,
          ctaLabel: CTA_RENEW,
        };
      }
      return null;
    }
    case 'grace': {
      const days = daysUntil(snapshot.graceEndsAt, now);
      if (days !== null && days <= 0) {
        return {
          kind: 'grace_expired',
          tone: 'danger',
          title: 'مهلت پرداخت به پایان رسید',
          message: 'برای جلوگیری از قطع دسترسی، فاکتور معوق را پرداخت کنید.',
          daysLeft: 0,
          ctaLabel: CTA_PAY,
        };
      }
      return {
        kind: 'grace',
        tone: 'danger',
        title: 'اشتراک در مهلت پرداخت است',
        message:
          days === null
            ? 'فاکتور معوق را پرداخت کنید تا دسترسی قطع نشود.'
            : `مهلت پرداخت تا ${daysPhrase(days)} دیگر به پایان می‌رسد.`,
        daysLeft: days,
        ctaLabel: CTA_PAY,
      };
    }
    case 'active': {
      const days = daysUntil(snapshot.currentPeriodEnd, now);
      if (days === null) return null;
      if (days < 0) {
        return {
          kind: 'period_expired',
          tone: 'danger',
          title: 'دوره اخیر اشتراک به پایان رسید',
          message: 'برای ادامه ثبت داده، اشتراک را تمدید کنید.',
          daysLeft: 0,
          ctaLabel: CTA_RENEW,
        };
      }
      if (snapshot.cancelAtPeriodEnd === true) {
        return {
          kind: 'cancel_at_period_end',
          tone: 'info',
          title: 'اشتراک در پایان دوره لغو می‌شود',
          message: `دسترسی تا ${daysPhrase(days)} دیگر (پایان دوره جاری) برقرار است.`,
          daysLeft: days,
          ctaLabel: 'فعال‌سازی مجدد',
        };
      }
      if (days <= SUBSCRIPTION_WARNING_DAYS) {
        return {
          kind: 'period_ending',
          tone: 'info',
          title: 'پایان دوره جاری نزدیک است',
          message: `دوره جاری تا ${daysPhrase(days)} دیگر به پایان می‌رسد.`,
          daysLeft: days,
          ctaLabel: CTA_RENEW,
        };
      }
      return null;
    }
    case 'past_due':
      return {
        kind: 'past_due',
        tone: 'danger',
        title: 'پرداخت اشتراک عقب‌افتاده است',
        message: 'فاکتور معوق را پرداخت کنید تا دسترسی قطع نشود.',
        daysLeft: null,
        ctaLabel: CTA_PAY,
      };
    case 'suspended':
      return {
        kind: 'inactive',
        tone: 'danger',
        title: 'اشتراک معلق است',
        message: 'دسترسی نوشتن قطع است؛ داده‌ها همچنان قابل مشاهده و خروجی‌گیری هستند.',
        daysLeft: null,
        ctaLabel: CTA_RENEW,
      };
    case 'canceled':
      return {
        kind: 'inactive',
        tone: 'danger',
        title: 'اشتراک لغو شده است',
        message: 'دسترسی نوشتن قطع است؛ برای ادامه، اشتراک را دوباره فعال کنید.',
        daysLeft: null,
        ctaLabel: CTA_RENEW,
      };
    case 'expired':
      return {
        kind: 'inactive',
        tone: 'danger',
        title: 'اشتراک منقضی شده است',
        message: 'دسترسی نوشتن قطع است؛ داده‌ها همچنان قابل مشاهده و خروجی‌گیری هستند.',
        daysLeft: null,
        ctaLabel: CTA_RENEW,
      };
    default:
      return null;
  }
}

/** بنر حالت 403 `SUBSCRIPTION_INACTIVE` (وقتی API نوشتن را رد می‌کند). */
export function inactiveResponseNotice(detail: string | null = null): SubscriptionNotice {
  return {
    kind: 'inactive_response',
    tone: 'danger',
    title: 'اشتراک فعال نیست',
    message:
      detail !== null && detail !== ''
        ? detail
        : 'این عملیات نیازمند اشتراک فعال است. برای تمدید و پرداخت فاکتور اقدام کنید.',
    daysLeft: null,
    ctaLabel: CTA_RENEW,
  };
}

/** فاکتور قابل پرداخت (issued یا overdue). */
export interface PayableInvoice {
  id: string;
  number: string;
  amountRial: number;
  status: string;
  dueAt: string | null;
}

/** فیلتر فاکتورهای قابل پرداخت و مرتب‌سازی بر اساس سررسید (قدیمی‌تر اول). */
export function payableInvoices<T extends PayableInvoice>(invoices: readonly T[], limit = 5): T[] {
  return invoices
    .filter((inv) => inv.status === 'issued' || inv.status === 'overdue')
    .slice()
    .sort((a, b) => {
      const ta = a.dueAt === null ? Number.MAX_SAFE_INTEGER : Date.parse(a.dueAt);
      const tb = b.dueAt === null ? Number.MAX_SAFE_INTEGER : Date.parse(b.dueAt);
      return ta - tb;
    })
    .slice(0, limit);
}
