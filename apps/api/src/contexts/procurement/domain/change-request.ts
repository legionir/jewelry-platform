/**
 * Procurement context — موجودیت درخواست تغییر (ChangeRequest).
 *
 * پس از ثبت/ارسال سفارش خرید، هر تغییر مهم در خطوط یا قیمت (قیمت master تغییر
 * می‌کند) فقط از طریق یک ChangeRequest انجام می‌شود. وضعیت‌ها:
 * pending → approved | rejected. در صورت تأیید، محتوای درخواست روی سفارش
 * اعمال و version آن افزایش می‌یابد.
 */

import { InvalidStatusTransitionError, ReasonRequiredError } from './errors.js';
import { assertNonNegativeMoney, assertPositiveMoney } from './money.js';

/** وضعیت‌های مجاز ChangeRequest. */
export type ChangeRequestStatus = 'pending' | 'approved' | 'rejected';

/** خط پیشنهادی در ChangeRequest. */
export interface ChangeRequestLine {
  readonly lineId: string;
  readonly skuId: string;
  readonly quantity: string;
  readonly unitPriceRial: string;
}

/** موجودیت ChangeRequest. */
export interface ChangeRequest {
  readonly id: string;
  readonly organizationId: string;
  readonly purchaseOrderId: string;
  readonly reason: string;
  readonly lines: readonly ChangeRequestLine[];
  readonly status: ChangeRequestStatus;
  readonly createdAt: Date;
  readonly decidedAt: Date | null;
  readonly decisionNote: string | null;
}

/** ورودی ساخت ChangeRequest. */
export interface CreateChangeRequestInput {
  readonly id: string;
  readonly organizationId: string;
  readonly purchaseOrderId: string;
  readonly reason: string;
  readonly lines: readonly ChangeRequestLine[];
  readonly createdAt: Date;
}

/** وضعیت‌های مجاز برای انتقال از هر وضعیت. */
const ALLOWED_TRANSITIONS: Readonly<Record<ChangeRequestStatus, readonly ChangeRequestStatus[]>> = {
  pending: ['approved', 'rejected'],
  approved: [],
  rejected: [],
};

/** ساخت ChangeRequest در وضعیت pending. */
export function createChangeRequest(input: CreateChangeRequestInput): ChangeRequest {
  if (input.reason == null || input.reason.trim() === '') {
    throw new ReasonRequiredError('درخواست تغییر');
  }
  if (input.lines.length === 0) {
    throw new ReasonRequiredError('درخواست تغییر باید حداقل یک خط داشته باشد');
  }
  for (const line of input.lines) {
    assertPositiveMoney(line.quantity, 'quantity');
    assertNonNegativeMoney(line.unitPriceRial, 'unitPriceRial');
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    purchaseOrderId: input.purchaseOrderId,
    reason: input.reason.trim(),
    lines: input.lines,
    status: 'pending',
    createdAt: input.createdAt,
    decidedAt: null,
    decisionNote: null,
  };
}

/** انتقال وضعیت ChangeRequest با اعتبارسنجی. */
export function transitionChangeRequestStatus(
  changeRequest: ChangeRequest,
  to: ChangeRequestStatus,
  options: { decidedAt: Date; note?: string | null },
): ChangeRequest {
  if (changeRequest.status === to) {
    throw new InvalidStatusTransitionError('ChangeRequest', changeRequest.status, to);
  }
  if (!ALLOWED_TRANSITIONS[changeRequest.status].includes(to)) {
    throw new InvalidStatusTransitionError('ChangeRequest', changeRequest.status, to);
  }
  return {
    ...changeRequest,
    status: to,
    decidedAt: options.decidedAt,
    decisionNote: options.note ?? null,
  };
}
