import { describe, expect, it } from 'vitest';
import {
  daysUntil,
  evaluateSubscriptionNotice,
  hasAccess,
  inactiveResponseNotice,
  payableInvoices,
  SUBSCRIPTION_WARNING_DAYS,
  type PayableInvoice,
  type SubscriptionSnapshot,
} from './subscription-notice';

const NOW = new Date('2026-12-23T12:00:00Z');
const day = 86_400_000;
const iso = (offsetDays: number): string => new Date(NOW.getTime() + offsetDays * day).toISOString();

function snapshot(overrides: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot {
  return {
    id: 'sub-1',
    organizationId: 'org-1',
    planId: 'plan-1',
    status: 'active',
    trialEndsAt: null,
    graceEndsAt: null,
    currentPeriodStart: iso(-25),
    currentPeriodEnd: iso(30),
    cancelAtPeriodEnd: false,
    priceRial: 1_500_000,
    ...overrides,
  };
}

describe('subscription-notice: daysUntil', () => {
  it('گرد به بالا و null برای ورودی خالی/نامعتبر', () => {
    expect(daysUntil(iso(3), NOW)).toBe(3);
    expect(daysUntil(new Date(NOW.getTime() + 1.5 * day).toISOString(), NOW)).toBe(2);
    expect(daysUntil(null, NOW)).toBeNull();
    expect(daysUntil('not-a-date', NOW)).toBeNull();
  });
});

describe('subscription-notice: hasAccess (آینه hasPaidAccess)', () => {
  it('trial/active/grace در زمان معتبر دسترسی دارند', () => {
    expect(hasAccess(snapshot({ status: 'trial', trialEndsAt: iso(1) }), NOW)).toBe(true);
    expect(hasAccess(snapshot({ status: 'active', currentPeriodEnd: iso(1) }), NOW)).toBe(true);
    expect(hasAccess(snapshot({ status: 'grace', graceEndsAt: iso(1) }), NOW)).toBe(true);
  });

  it('پایان تاریخ و وضعیت‌های غیرفعال دسترسی ندارند', () => {
    expect(hasAccess(snapshot({ status: 'trial', trialEndsAt: iso(-1) }), NOW)).toBe(false);
    expect(hasAccess(snapshot({ status: 'active', currentPeriodEnd: iso(0) }), NOW)).toBe(false);
    expect(hasAccess(snapshot({ status: 'suspended' }), NOW)).toBe(false);
    expect(hasAccess(snapshot({ status: 'canceled' }), NOW)).toBe(false);
    expect(hasAccess(snapshot({ status: 'expired' }), NOW)).toBe(false);
    expect(hasAccess(snapshot({ status: 'past_due' }), NOW)).toBe(false);
  });
});

describe('subscription-notice: evaluateSubscriptionNotice', () => {
  it('سازمان بدون اشتراک یا اشتراک فعال بی‌خطر بنر ندارد', () => {
    expect(evaluateSubscriptionNotice(null, NOW)).toBeNull();
    expect(evaluateSubscriptionNotice(snapshot(), NOW)).toBeNull();
    expect(evaluateSubscriptionNotice(snapshot({ status: 'trial', trialEndsAt: iso(20) }), NOW)).toBeNull();
  });

  it('trial در شرف پایان (≤ آستانه) هشدار با CTA تمدید و روز فارسی', () => {
    const notice = evaluateSubscriptionNotice(
      snapshot({ status: 'trial', trialEndsAt: iso(SUBSCRIPTION_WARNING_DAYS - 2) }),
      NOW,
    );
    expect(notice).not.toBeNull();
    expect(notice?.kind).toBe('trial_ending');
    expect(notice?.tone).toBe('warning');
    expect(notice?.daysLeft).toBe(5);
    expect(notice?.ctaLabel).toBe('تمدید اشتراک');
    expect(notice?.message).toContain('۵ روز');
  });

  it('trial تمام‌شده danger با CTA است', () => {
    const notice = evaluateSubscriptionNotice(snapshot({ status: 'trial', trialEndsAt: iso(-1) }), NOW);
    expect(notice?.kind).toBe('trial_expired');
    expect(notice?.tone).toBe('danger');
    expect(notice?.ctaLabel).not.toBeNull();
  });

  it('grace با روزهای مهلت و CTA پرداخت', () => {
    const ok = evaluateSubscriptionNotice(snapshot({ status: 'grace', graceEndsAt: iso(2) }), NOW);
    expect(ok?.kind).toBe('grace');
    expect(ok?.tone).toBe('danger');
    expect(ok?.ctaLabel).toBe('پرداخت و تمدید');
    expect(ok?.daysLeft).toBe(2);

    const done = evaluateSubscriptionNotice(snapshot({ status: 'grace', graceEndsAt: iso(-1) }), NOW);
    expect(done?.kind).toBe('grace_expired');
    expect(done?.daysLeft).toBe(0);
  });

  it('active: پایان دوره نزدیک، پایان دوره گذشته و cancelAtPeriodEnd', () => {
    const ending = evaluateSubscriptionNotice(
      snapshot({ status: 'active', currentPeriodEnd: iso(3) }),
      NOW,
    );
    expect(ending?.kind).toBe('period_ending');
    expect(ending?.tone).toBe('info');

    const held = evaluateSubscriptionNotice(
      snapshot({ status: 'active', currentPeriodEnd: iso(3), cancelAtPeriodEnd: true }),
      NOW,
    );
    expect(held?.kind).toBe('cancel_at_period_end');
    expect(held?.ctaLabel).toBe('فعال‌سازی مجدد');

    const over = evaluateSubscriptionNotice(
      snapshot({ status: 'active', currentPeriodEnd: iso(-2) }),
      NOW,
    );
    expect(over?.kind).toBe('period_expired');
    expect(over?.tone).toBe('danger');
  });

  it('وضعیت‌های غیرفعال بنر danger با CTA دارند', () => {
    for (const status of ['suspended', 'canceled', 'expired', 'past_due']) {
      const notice = evaluateSubscriptionNotice(snapshot({ status }), NOW);
      expect(notice, status).not.toBeNull();
      expect(notice?.tone, status).toBe('danger');
      expect(notice?.ctaLabel, status).not.toBeNull();
    }
  });

  it('inactiveResponseNotice پیام سرور را در صورت وجود نگه می‌دارد', () => {
    const withDetail = inactiveResponseNotice('اشتراک سازمان فعال نیست');
    expect(withDetail.kind).toBe('inactive_response');
    expect(withDetail.message).toBe('اشتراک سازمان فعال نیست');
    expect(withDetail.ctaLabel).toBe('تمدید اشتراک');
    expect(inactiveResponseNotice().message.length).toBeGreaterThan(0);
  });
});

describe('subscription-notice: payableInvoices', () => {
  const invoice = (id: string, status: string, dueAt: string | null): PayableInvoice => ({
    id,
    number: 'INV-' + id,
    amountRial: 1_000_000,
    status,
    dueAt,
  });

  it('فقط issued و overdue را برمی‌گرداند، بر اساس سررسید صعودی', () => {
    const result = payableInvoices([
      invoice('paid', 'paid', iso(-5)),
      invoice('draft', 'draft', iso(1)),
      invoice('void', 'void', iso(-3)),
      invoice('late', 'overdue', iso(-10)),
      invoice('soon', 'issued', iso(4)),
      invoice('nodue', 'issued', null),
    ]);
    expect(result.map((i) => i.id)).toEqual(['late', 'soon', 'nodue']);
  });

  it('سقف تعداد را رعایت می‌کند', () => {
    const many = Array.from({ length: 8 }, (_, i) => invoice('i' + i, 'issued', iso(i)));
    expect(payableInvoices(many, 5)).toHaveLength(5);
  });
});
