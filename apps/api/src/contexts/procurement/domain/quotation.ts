/**
 * Procurement context — موجودیت نقل‌قول (Quotation).
 *
 * تأمین‌کننده در پاسخ به یک RFQ نقل‌قول صادر می‌کند. قیمت و شرایط در لحظهٔ
 * صدور به‌صورت snapshot در خطوط و سند ذخیره می‌شود. وضعیت‌ها:
 * draft → issued → accepted | rejected | expired.
 */

import {
  EmptyLinesError,
  InvalidStatusTransitionError,
  InvalidDocumentStateError,
} from './errors.js';
import { assertNonNegativeMoney, assertPositiveMoney, multiplyMoney, sumMoney } from './money.js';

/** وضعیت‌های مجاز Quotation. */
export type QuotationStatus = 'draft' | 'issued' | 'accepted' | 'rejected' | 'expired';

/** یک خط نقل‌قول (قیمت یکای snapshot). */
export interface QuotationLine {
  readonly lineId: string;
  readonly skuId: string;
  readonly quantity: string;
  readonly unitPriceRial: string;
  readonly totalRial: string;
}

/** موجودیت Quotation. */
export interface Quotation {
  readonly id: string;
  readonly organizationId: string;
  readonly rfqId: string;
  readonly buyerOrganizationId: string;
  readonly code: string;
  readonly status: QuotationStatus;
  readonly validUntil: Date | null;
  readonly terms: string | null;
  readonly lines: readonly QuotationLine[];
  readonly totalRial: string;
  readonly createdAt: Date;
  readonly issuedAt: Date | null;
  readonly decidedAt: Date | null;
  readonly decisionNote: string | null;
}

/** ورودی ساخت Quotation. */
export interface CreateQuotationInput {
  readonly id: string;
  readonly organizationId: string;
  readonly rfqId: string;
  readonly buyerOrganizationId: string;
  readonly code: string;
  readonly validUntil?: Date | null;
  readonly terms?: string | null;
  readonly lines: readonly {
    readonly lineId: string;
    readonly skuId: string;
    readonly quantity: string;
    readonly unitPriceRial: string;
  }[];
  readonly createdAt: Date;
}

/** وضعیت‌های مجاز برای انتقال از هر وضعیت. */
const ALLOWED_TRANSITIONS: Readonly<Record<QuotationStatus, readonly QuotationStatus[]>> = {
  draft: ['issued', 'rejected'],
  issued: ['accepted', 'rejected', 'expired'],
  accepted: [],
  rejected: [],
  expired: [],
};

/** ساخت Quotation در وضعیت draft با محاسبهٔ total هر خط. */
export function createQuotation(input: CreateQuotationInput): Quotation {
  if (input.lines.length === 0) {
    throw new EmptyLinesError('Quotation');
  }
  const lines: QuotationLine[] = input.lines.map((line) => {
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
    rfqId: input.rfqId,
    buyerOrganizationId: input.buyerOrganizationId,
    code: input.code,
    status: 'draft',
    validUntil: input.validUntil ?? null,
    terms: input.terms ?? null,
    lines,
    totalRial: sumMoney(lines.map((l) => l.totalRial)),
    createdAt: input.createdAt,
    issuedAt: null,
    decidedAt: null,
    decisionNote: null,
  };
}

/** انتقال وضعیت Quotation با اعتبارسنجی. */
export function transitionQuotationStatus(
  quotation: Quotation,
  to: QuotationStatus,
  options: { changedAt: Date; note?: string | null },
): Quotation {
  if (quotation.status === to) {
    throw new InvalidStatusTransitionError('Quotation', quotation.status, to);
  }
  if (!ALLOWED_TRANSITIONS[quotation.status].includes(to)) {
    throw new InvalidStatusTransitionError('Quotation', quotation.status, to);
  }
  if (to === 'issued' && quotation.validUntil === null) {
    throw new InvalidDocumentStateError('نقل‌قول باید پیش از صدور دارای validUntil باشد.');
  }
  return {
    ...quotation,
    status: to,
    issuedAt: to === 'issued' ? options.changedAt : quotation.issuedAt,
    decidedAt: ['accepted', 'rejected', 'expired'].includes(to) ? options.changedAt : quotation.decidedAt,
    decisionNote: options.note ?? quotation.decisionNote,
  };
}
