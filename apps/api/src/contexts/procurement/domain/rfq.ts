/**
 * Procurement context — موجودیت درخواست استعلام قیمت (RFQ).
 *
 * RFQ توسط خریدار (buyer) ساخته می‌شود و برای تأمین‌کننده (supplier) ارسال
 * می‌شود تا نقل‌قول (quotation) تولید کند. وضعیت‌ها:
 * draft → submitted → closed | cancelled.
 */

import {
  EmptyLinesError,
  InvalidStatusTransitionError,
  ReasonRequiredError,
} from './errors.js';
import { assertPositiveMoney } from './money.js';

/** وضعیت‌های مجاز RFQ. */
export type RfqStatus = 'draft' | 'submitted' | 'closed' | 'cancelled';

/** یک خط RFQ. */
export interface RfqLine {
  readonly skuId: string;
  readonly quantity: string;
}

/** موجودیت RFQ. */
export interface Rfq {
  readonly id: string;
  readonly organizationId: string;
  readonly sourceOrganizationId: string;
  readonly code: string;
  readonly status: RfqStatus;
  readonly requestedDeliveryDate: Date | null;
  readonly notes: string | null;
  readonly lines: readonly RfqLine[];
  readonly createdAt: Date;
  readonly submittedAt: Date | null;
  readonly closedAt: Date | null;
  readonly cancelReason: string | null;
}

/** ورودی ساخت RFQ. */
export interface CreateRfqInput {
  readonly id: string;
  readonly organizationId: string;
  readonly sourceOrganizationId: string;
  readonly code: string;
  readonly requestedDeliveryDate?: Date | null;
  readonly notes?: string | null;
  readonly lines: readonly RfqLine[];
  readonly createdAt: Date;
}

/** وضعیت‌های مجاز برای انتقال از هر وضعیت. */
const ALLOWED_TRANSITIONS: Readonly<Record<RfqStatus, readonly RfqStatus[]>> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['closed', 'cancelled'],
  closed: [],
  cancelled: [],
};

/** ساخت RFQ در وضعیت draft. */
export function createRfq(input: CreateRfqInput): Rfq {
  if (input.lines.length === 0) {
    throw new EmptyLinesError('RFQ');
  }
  for (const line of input.lines) {
    assertPositiveMoney(line.quantity, 'quantity');
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    sourceOrganizationId: input.sourceOrganizationId,
    code: input.code,
    status: 'draft',
    requestedDeliveryDate: input.requestedDeliveryDate ?? null,
    notes: input.notes ?? null,
    lines: input.lines,
    createdAt: input.createdAt,
    submittedAt: null,
    closedAt: null,
    cancelReason: null,
  };
}

/** انتقال وضعیت RFQ با اعتبارسنجی و ثبت زمان. */
export function transitionRfqStatus(
  rfq: Rfq,
  to: RfqStatus,
  options: { changedAt: Date; cancelReason?: string | null },
): Rfq {
  if (rfq.status === to) {
    throw new InvalidStatusTransitionError('RFQ', rfq.status, to);
  }
  if (!ALLOWED_TRANSITIONS[rfq.status].includes(to)) {
    throw new InvalidStatusTransitionError('RFQ', rfq.status, to);
  }
  if (to === 'cancelled' && (options.cancelReason == null || options.cancelReason.trim() === '')) {
    throw new ReasonRequiredError('انصراف RFQ');
  }
  return {
    ...rfq,
    status: to,
    ...(to === 'submitted' ? { submittedAt: options.changedAt } : {}),
    ...(to === 'closed' ? { closedAt: options.changedAt } : {}),
    cancelReason: to === 'cancelled' ? options.cancelReason ?? null : rfq.cancelReason,
  };
}
