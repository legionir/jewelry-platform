import { describe, it, expect } from 'vitest';
import {
  formatDate,
  formatDateJalali,
  formatDateTime,
  JIP_TIME_ZONE,
} from '@jip/formatting';
import {
  formatRial,
  formatToman,
  formatMoneyPair,
  rialToToman,
} from '@jip/formatting';
import { formatWeight } from '@jip/formatting';
import { formatFineness, formatKarat, finenessFromKarat } from '@jip/formatting';

describe('locale enforcement (P13.27)', () => {
  it('single source of truth: Asia/Tehran', () => {
    expect(JIP_TIME_ZONE).toBe('Asia/Tehran');
  });

  it('jalali default renders in Tehran timezone', () => {
    const atTehranMidnight = new Date('2026-01-15T20:30:00.000Z');
    const tehran = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      calendar: 'persian',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).format(atTehranMidnight);
    const utc = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'UTC',
      calendar: 'persian',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).format(atTehranMidnight);
    expect(tehran).not.toBe(utc);
    expect(formatDateJalali(atTehranMidnight)).toBe(tehran);
    expect(formatDateJalali(atTehranMidnight, { timeZone: 'UTC' })).toBe(utc);
  });

  it('gregorian date/time default to Tehran too', () => {
    const d = new Date('2026-01-15T20:30:00.000Z');
    const tehran = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).format(d);
    expect(formatDate(d)).toBe(tehran);
    const tehranDT = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    }).format(d);
    expect(formatDateTime(d)).toBe(tehranDT);
  });

  it('rial/toman pair (10 rial = 1 toman, display only)', () => {
    expect(rialToToman('100')).toBe(10n);
    const pair = formatMoneyPair('1234567890');
    expect(pair.rial).toBe(formatRial('1234567890'));
    expect(pair.toman).toBe(formatToman('1234567890'));
    expect(pair.rial).toContain('ریال');
    expect(pair.toman).toContain('تومان');
  });

  it('weight and fineness converters', () => {
    expect(formatWeight(15.375)).toContain('گرم');
    expect(formatFineness(750)).toContain('/۱۰۰۰');
    expect(finenessFromKarat(18)).toBeCloseTo(750, 6);
    expect(formatKarat(750)).toContain('عیار');
  });
});
