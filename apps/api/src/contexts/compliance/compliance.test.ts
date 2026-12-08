/**
 * Compliance context — تست‌های واحد use caseها.
 */

import { describe, expect, it } from 'vitest';
import {
  createRulebookVersion,
  activateRulebookVersion,
  supersedeRulebookVersion,
  resolveActiveVersionAt,
  RulebookVersionStatus,
} from './domain/rulebook.js';
import {
  createInvoice,
  issueInvoice,
  sumMoney,
  isValidMoney,
  isValidWeight,
  isValidRate,
  InvoiceStatus,
} from './domain/invoice.js';
import { computeLineTotal } from './application/invoice.js';
import { InMemorySmsAdapter } from './infrastructure/adapters.js';

describe('rulebook versioning (domain)', () => {
  it('creates a draft version with immutable fields', () => {
    const version = createRulebookVersion({
      id: 'rb-1',
      organizationId: 'org-1',
      code: 'VAT',
      version: 1,
      content: '{"rate":0.09}',
      createdByUserId: 'user-1',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(version.status).toBe(RulebookVersionStatus.Draft);
    expect(version.effectiveFrom).toBeNull();
    expect(version.version).toBe(1);
  });

  it('activation sets effectiveFrom and status without mutating the original', () => {
    const draft = createRulebookVersion({
      id: 'rb-1',
      organizationId: 'org-1',
      code: 'VAT',
      version: 1,
      content: '{"rate":0.09}',
      createdByUserId: 'user-1',
    });
    const effectiveFrom = new Date('2026-03-01T00:00:00.000Z');
    const activated = activateRulebookVersion(draft, effectiveFrom);

    expect(activated.status).toBe(RulebookVersionStatus.Active);
    expect(activated.effectiveFrom).toEqual(effectiveFrom);
    // نسخه اصلی دست‌نخورده می‌ماند (immutable).
    expect(draft.status).toBe(RulebookVersionStatus.Draft);
    expect(draft.effectiveFrom).toBeNull();
  });

  it('supersede keeps content but changes status', () => {
    const draft = createRulebookVersion({
      id: 'rb-1',
      organizationId: 'org-1',
      code: 'VAT',
      version: 1,
      content: 'x',
      createdByUserId: 'user-1',
    });
    const superseded = supersedeRulebookVersion(
      activateRulebookVersion(draft, new Date('2026-01-01T00:00:00.000Z')),
    );
    expect(superseded.status).toBe(RulebookVersionStatus.Superseded);
    expect(superseded.content).toBe('x');
  });

  it('resolves the active version at a given instant', () => {
    const v1 = activateRulebookVersion(
      createRulebookVersion({
        id: 'rb-1',
        organizationId: 'org-1',
        code: 'VAT',
        version: 1,
        content: 'v1',
        createdByUserId: 'user-1',
      }),
      new Date('2026-01-01T00:00:00.000Z'),
    );
    const v2 = activateRulebookVersion(
      createRulebookVersion({
        id: 'rb-2',
        organizationId: 'org-1',
        code: 'VAT',
        version: 2,
        content: 'v2',
        createdByUserId: 'user-1',
      }),
      new Date('2026-02-01T00:00:00.000Z'),
    );

    // قبل از اثر v1: هیچ نسخه‌ای فعال نیست.
    expect(resolveActiveVersionAt([v1, v2], new Date('2025-12-31T00:00:00.000Z'))).toBeNull();
    // در بازه اثر v1: نسخه 1.
    expect(resolveActiveVersionAt([v1, v2], new Date('2026-01-15T00:00:00.000Z'))?.id).toBe('rb-1');
    // بعد از اثر v2: نسخه 2.
    expect(resolveActiveVersionAt([v1, v2], new Date('2026-02-15T00:00:00.000Z'))?.id).toBe('rb-2');
    // نسخه superseded دیگر فعال نیست.
    const supersededV1 = supersedeRulebookVersion(v1);
    expect(
      resolveActiveVersionAt([supersededV1, v2], new Date('2026-01-15T00:00:00.000Z')),
    ).toBeNull();
  });
});

describe('invoice components (domain)', () => {
  it('validates decimal formats', () => {
    expect(isValidMoney('123.45')).toBe(true);
    expect(isValidMoney('123.456')).toBe(false);
    expect(isValidMoney('-1.00')).toBe(false);
    expect(isValidWeight('10.1234')).toBe(true);
    expect(isValidWeight('10.12345')).toBe(false);
    expect(isValidRate('3500000')).toBe(true);
    expect(isValidRate('0')).toBe(false);
  });

  it('sums money with exact decimal arithmetic', () => {
    expect(sumMoney(['0.01', '0.02'])).toBe('0.03');
    expect(sumMoney(['1.10', '2.20', '3.30'])).toBe('6.60');
    expect(sumMoney(['0.005'])).toBe('0.00'); // فقط 2 رقم اعشار معتبر است
  });

  it('creates a draft invoice and issues it immutably', () => {
    const draft = createInvoice({
      id: 'inv-1',
      organizationId: 'org-1',
      items: [],
      createdByUserId: 'user-1',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    expect(draft.status).toBe(InvoiceStatus.Draft);
    expect(draft.invoiceNumber).toBeNull();

    const issued = issueInvoice(draft, 'INV-1400-0001', new Date('2026-01-02T00:00:00.000Z'));
    expect(issued.status).toBe(InvoiceStatus.Issued);
    expect(issued.invoiceNumber).toBe('INV-1400-0001');
    // draft اصلی بدون تغییر (immutable copy).
    expect(draft.status).toBe(InvoiceStatus.Draft);
  });

  it('computes line total from weight, rate, wage and tax', () => {
    // 10.5 گرم × 3,500,000 = 36,750,000 + اجرت 500,000 + مالیات 0
    expect(
      computeLineTotal({
        weightG: '10.5',
        rateSnapshot: '3500000',
        wageAmount: '500000',
        taxAmount: '0',
      }),
    ).toBe('37250000.00');

    // گرد کردن: 0.00005 گرم × 1 = 0.00005 → 0.00
    expect(
      computeLineTotal({
        weightG: '0.00005',
        rateSnapshot: '1',
        wageAmount: '0',
        taxAmount: '0',
      }),
    ).toBe('0.00');

    // گرد کردن به بالا: 0.00005 × 1.5 = 0.000075 → 0.00 (زیر نیم‌واحد)
    expect(
      computeLineTotal({
        weightG: '1',
        rateSnapshot: '0.00005',
        wageAmount: '0.01',
        taxAmount: '0.01',
      }),
    ).toBe('0.02');
  });
});

describe('sms adapter (stub)', () => {
  it('accepts a valid recipient and records the send', async () => {
    const adapter = new InMemorySmsAdapter();
    const result = await adapter.send({ to: '09121234567', text: 'سلام' });
    expect(result.accepted).toBe(true);
    expect(result.providerMessageId).toBe('sms-1');
    expect(adapter.sent).toHaveLength(1);
  });

  it('rejects an invalid recipient', async () => {
    const adapter = new InMemorySmsAdapter();
    await expect(adapter.send({ to: '123', text: 'سلام' })).rejects.toThrow();
    expect(adapter.sent).toHaveLength(0);
  });

  it('fails all sends when configured', async () => {
    const adapter = new InMemorySmsAdapter({ failAll: true });
    const result = await adapter.send({ to: '09121234567', text: 'سلام' });
    expect(result.accepted).toBe(false);
    expect(adapter.sent).toHaveLength(0);
  });
});
