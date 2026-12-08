/**
 * Network context — entity «ارجاع تجاری» (DATA_MODEL section 5: network.trade_references).
 *
 * فقط ارجاع و وضعیت تطبیق سند تجاری است؛ دفتر مالی مشترک نیست. هر طرف
 * دفتر/سند مستقل خودش را دارد و فقط وضعیت مشترک همگام می‌شود.
 */

import { NetworkError } from './errors.js';

/** وضعیت تطبیق ارجاع تجاری. */
export const TRADE_REFERENCE_STATUSES = ['pending', 'matched', 'disputed', 'closed'] as const;
export type TradeReferenceStatus = (typeof TRADE_REFERENCE_STATUSES)[number];

/** گذارهای مجاز وضعیت. */
const ALLOWED_TRANSITIONS: Record<TradeReferenceStatus, ReadonlyArray<TradeReferenceStatus>> = {
  pending: ['matched', 'disputed'],
  matched: ['disputed', 'closed'],
  disputed: ['matched', 'closed'],
  closed: [],
};

/** ارجاع تجاری یافت نشد (یا در دید سازمان جاری نیست). */
export class TradeReferenceNotFoundError extends NetworkError {
  constructor(id: string) {
    super('TRADE_REFERENCE_NOT_FOUND', 'ارجاع تجاری یافت نشد: ' + id, 404);
  }
}

/** ارجاع تجاری نامعتبر است (ورودی نامعتبر). */
export class InvalidTradeReferenceError extends NetworkError {
  constructor(message: string) {
    super('INVALID_TRADE_REFERENCE', message, 400);
  }
}

/** گذار وضعیت مجاز نیست. */
export class TradeReferenceStateError extends NetworkError {
  constructor(id: string, from: TradeReferenceStatus, to: TradeReferenceStatus) {
    super(
      'TRADE_REFERENCE_STATE',
      'گذار وضعیت ارجاع ' + id + ' از ' + from + ' به ' + to + ' مجاز نیست.',
      409,
    );
  }
}

/** entity ارجاع تجاری. */
export interface TradeReference {
  readonly id: string;
  /** سازمان ثبت‌کننده (یکی از دو طرف معامله). */
  readonly organizationId: string;
  readonly sellerOrganizationId: string;
  readonly buyerOrganizationId: string;
  readonly sourceDocumentType: string;
  readonly sourceDocumentId: string;
  readonly counterDocumentRef: string | null;
  readonly correlationId: string;
  readonly status: TradeReferenceStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** ورودی ثبت ارجاع تجاری. */
export interface RecordTradeReferenceInput {
  id: string;
  organizationId: string;
  sellerOrganizationId: string;
  buyerOrganizationId: string;
  sourceDocumentType: string;
  sourceDocumentId: string;
  counterDocumentRef?: string | null | undefined;
  correlationId: string;
  createdAt?: Date | undefined;
}

function requireId(value: string, name: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new InvalidTradeReferenceError('شناسه ' + name + ' الزامی است.');
  }
  return trimmed;
}

/** ثبت ارجاع تجاری جدید (وضعیت اولیه pending). */
export function recordTradeReference(input: RecordTradeReferenceInput): TradeReference {
  const organizationId = requireId(input.organizationId, 'سازمان');
  const sellerOrganizationId = requireId(input.sellerOrganizationId, 'فروشنده');
  const buyerOrganizationId = requireId(input.buyerOrganizationId, 'خریدار');
  if (sellerOrganizationId === buyerOrganizationId) {
    throw new InvalidTradeReferenceError('فروشنده و خریدار نمی‌توانند یک سازمان باشند.');
  }
  if (organizationId !== sellerOrganizationId && organizationId !== buyerOrganizationId) {
    throw new InvalidTradeReferenceError('ثبت‌کننده باید یکی از دو طرف معامله باشد.');
  }
  const sourceDocumentType = requireId(input.sourceDocumentType, 'نوع سند مبدأ');
  const sourceDocumentId = requireId(input.sourceDocumentId, 'سند مبدأ');
  const correlationId = requireId(input.correlationId, 'همبستگی');
  const createdAt = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId,
    sellerOrganizationId,
    buyerOrganizationId,
    sourceDocumentType,
    sourceDocumentId,
    counterDocumentRef: input.counterDocumentRef ?? null,
    correlationId,
    status: 'pending',
    createdAt,
    updatedAt: createdAt,
  };
}

/** آیا سازمان جاری طرف این ارجاع است؟ (tenant isolation) */
export function isTradeReferenceVisibleTo(reference: TradeReference, organizationId: string): boolean {
  return (
    reference.organizationId === organizationId ||
    reference.sellerOrganizationId === organizationId ||
    reference.buyerOrganizationId === organizationId
  );
}

/** گذار وضعیت ارجاع تجاری. */
export function transitionTradeReference(
  reference: TradeReference,
  to: TradeReferenceStatus,
  at: Date = new Date(),
): TradeReference {
  const allowed = ALLOWED_TRANSITIONS[reference.status];
  if (!allowed.includes(to)) {
    throw new TradeReferenceStateError(reference.id, reference.status, to);
  }
  return { ...reference, status: to, updatedAt: at };
}
