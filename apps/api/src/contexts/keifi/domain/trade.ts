/**
 * Keifi context — entity معامله (trade).
 *
 * جریان وزن/عیار/تحویل/تأیید: معامله با وزن و عیار اعلامی ساخته می‌شود، طرف
 * مقابل تحویل را تأیید می‌کند و در صورت اختلاف عیار/وزن، اختلاف به‌عنوان
 * status مستقل (disputed) ثبت می‌شود — بدون تغییر موجودی؛ تغییر موجودی فقط
 * با delivery تأییدشده مجاز است.
 */

/** وضعیت‌های معامله. */
export const TradeStatus = {
  Draft: 'draft',
  Delivered: 'delivered',
  Disputed: 'disputed',
  Confirmed: 'confirmed',
  Cancelled: 'cancelled',
} as const;

export type TradeStatus = (typeof TradeStatus)[keyof typeof TradeStatus];

/** انتقالهای مجاز وضعیت معامله. */
export const TRADE_TRANSITIONS: Readonly<Record<TradeStatus, readonly TradeStatus[]>> = {
  [TradeStatus.Draft]: [TradeStatus.Delivered, TradeStatus.Disputed, TradeStatus.Cancelled],
  [TradeStatus.Delivered]: [TradeStatus.Confirmed, TradeStatus.Disputed],
  [TradeStatus.Disputed]: [TradeStatus.Confirmed, TradeStatus.Cancelled],
  [TradeStatus.Confirmed]: [],
  [TradeStatus.Cancelled]: [],
};

/** آیا انتقال وضعیت مجاز است؟ */
export function canTransitionTrade(from: TradeStatus, to: TradeStatus): boolean {
  return TRADE_TRANSITIONS[from].includes(to);
}

/** entity معامله. */
export interface Trade {
  readonly id: string;
  readonly organizationId: string;
  readonly templateId: string;
  readonly title: string;
  /** وزن اعلامی به گرم (رشته decimal دقیق). */
  readonly declaredWeightG: string;
  /** عیار اعلامی (integer بین 1 و 1000). */
  readonly declaredFineness: number;
  /** وزن تأییدشده به گرم (پس از تحویل). */
  readonly confirmedWeightG: string | null;
  /** عیار تأییدشده (پس از تحویل). */
  readonly confirmedFineness: number | null;
  readonly status: TradeStatus;
  /** توضیح اختلاف عیار/وزن در وضعیت disputed. */
  readonly disputeReason: string | null;
  readonly createdByUserId: string;
  readonly counterpartyUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** داده لازم برای ساخت معامله جدید. */
export interface CreateTradeInput {
  readonly id: string;
  readonly organizationId: string;
  readonly templateId: string;
  readonly title: string;
  readonly declaredWeightG: string;
  readonly declaredFineness: number;
  readonly createdByUserId: string;
  readonly counterpartyUserId?: string | null;
  readonly createdAt?: Date;
}

/** اعتبارسنجی وزن decimal دقیق (رشته با حداکثر 4 رقم اعشار). */
export function isValidWeightG(weightG: string): boolean {
  return /^\d+(\.\d{1,4})?$/.test(weightG) && Number(weightG) > 0;
}

/** اعتبارسنجی عیار. */
export function isValidFineness(fineness: number): boolean {
  return Number.isInteger(fineness) && fineness >= 1 && fineness <= 1000;
}

/** ساخت معامله جدید (بدون side-effect). */
export function createTrade(input: CreateTradeInput): Trade {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId: input.organizationId,
    templateId: input.templateId,
    title: input.title,
    declaredWeightG: input.declaredWeightG,
    declaredFineness: input.declaredFineness,
    confirmedWeightG: null,
    confirmedFineness: null,
    status: TradeStatus.Draft,
    disputeReason: null,
    createdByUserId: input.createdByUserId,
    counterpartyUserId: input.counterpartyUserId ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

/** اعمال وزن/عیار تأییدشده پس از تحویل (بدون side-effect). */
export function applyConfirmedMeasurements(
  trade: Trade,
  confirmedWeightG: string,
  confirmedFineness: number,
): Trade {
  return {
    ...trade,
    confirmedWeightG,
    confirmedFineness,
    updatedAt: new Date(),
  };
}

/** ثبت اختلاف عیار/وزن به‌عنوان status مستقل (بدون side-effect). */
export function applyDispute(trade: Trade, reason: string): Trade {
  return {
    ...trade,
    status: TradeStatus.Disputed,
    disputeReason: reason,
    updatedAt: new Date(),
  };
}
