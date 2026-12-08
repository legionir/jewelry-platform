/**
 * Keifi context — entity تحویل (delivery).
 *
 * تغییر موجودی فقط با delivery تأییدشده مجاز است؛ تحویل تا زمان تأیید طرف
 * مقابل، موجودی را تغییر نمی‌دهد.
 */

import { TradeStatus, canTransitionTrade, type Trade } from './trade.js';

/** وضعیت‌های تحویل. */
export const DeliveryStatus = {
  Pending: 'pending',
  Confirmed: 'confirmed',
  Rejected: 'rejected',
} as const;

export type DeliveryStatus = (typeof DeliveryStatus)[keyof typeof DeliveryStatus];

/** entity تحویل. */
export interface Delivery {
  readonly id: string;
  readonly organizationId: string;
  readonly tradeId: string;
  /** وزن تحویل‌شده به گرم (decimal دقیق). */
  readonly weightG: string;
  /** عیار تحویل‌شده. */
  readonly fineness: number;
  readonly status: DeliveryStatus;
  /** کاربری که تحویل را ثبت کرده است. */
  readonly deliveredByUserId: string;
  /** کاربری که تحویل را تأیید کرده است (طرف مقابل). */
  readonly confirmedByUserId: string | null;
  readonly createdAt: Date;
  readonly confirmedAt: Date | null;
}

/** داده لازم برای ساخت تحویل جدید. */
export interface CreateDeliveryInput {
  readonly id: string;
  readonly organizationId: string;
  readonly tradeId: string;
  readonly weightG: string;
  readonly fineness: number;
  readonly deliveredByUserId: string;
  readonly createdAt?: Date;
}

/** ساخت تحویل جدید (بدون side-effect). */
export function createDelivery(input: CreateDeliveryInput): Delivery {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId: input.organizationId,
    tradeId: input.tradeId,
    weightG: input.weightG,
    fineness: input.fineness,
    status: DeliveryStatus.Pending,
    deliveredByUserId: input.deliveredByUserId,
    confirmedByUserId: null,
    createdAt: now,
    confirmedAt: null,
  };
}

/** تأیید تحویل توسط طرف مقابل (بدون side-effect). */
export function confirmDelivery(
  delivery: Delivery,
  confirmedByUserId: string,
): Delivery {
  return {
    ...delivery,
    status: DeliveryStatus.Confirmed,
    confirmedByUserId,
    confirmedAt: new Date(),
  };
}

/**
 * اعمال نتیجه تحویل روی معامله (بدون side-effect).
 *
 * اگر وزن/عیار تحویل با اعلامی یکی باشد معامله به delivered می‌رود؛ در غیر
 * این صورت اختلاف به‌عنوان status مستقل disputed ثبت می‌شود.
 */
export function applyDeliveryToTrade(
  trade: Trade,
  delivery: Delivery,
): Trade {
  const confirmed = delivery.status === DeliveryStatus.Confirmed;
  const weightMatches = trade.declaredWeightG === delivery.weightG;
  const finenessMatches = trade.declaredFineness === delivery.fineness;

  const next = {
    ...trade,
    confirmedWeightG: confirmed ? delivery.weightG : trade.confirmedWeightG,
    confirmedFineness: confirmed ? delivery.fineness : trade.confirmedFineness,
    updatedAt: new Date(),
  };

  if (confirmed && weightMatches && finenessMatches) {
    return { ...next, status: TradeStatus.Delivered };
  }
  if (confirmed) {
    const parts: string[] = [];
    if (!weightMatches) {
      parts.push(`وزن اعلامی ${trade.declaredWeightG} در برابر تحویل ${delivery.weightG}`);
    }
    if (!finenessMatches) {
      parts.push(`عیار اعلامی ${trade.declaredFineness} در برابر تحویل ${delivery.fineness}`);
    }
    return { ...next, status: TradeStatus.Disputed, disputeReason: parts.join('؛ ') };
  }
  return next;
}

/** بررسی مجاز بودن انتقال وضعیت معامله. */
export function assertTradeTransition(from: TradeStatus, to: TradeStatus): void {
  if (!canTransitionTrade(from, to)) {
    throw new Error(`INVALID_TRADE_TRANSITION:${from}:${to}`);
  }
}
