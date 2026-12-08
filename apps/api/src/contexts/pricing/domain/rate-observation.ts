/**
 * Pricing context — مشاهدات نرخ (DATA_MODEL §7: pricing.rate_observations).
 *
 * نرخ‌های بازار/دستی با مبنای عیار، مبلغ numeric (بدون float)، منبع، پنجره
 * اعتبار و تأیید. نرخ عمومی organization_id تهی دارد و فقط از service role
 * خوانده می‌شود (RLS fail-closed)؛ مصرف سازمانی پس از تأیید و رونوشت سازمانی.
 */

import { PricingError } from './errors.js';
import { assertPositiveMoney } from './money.js';

/** وضعیت مشاهده نرخ. */
export const RateObservationStatus = {
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
  Expired: 'expired',
} as const;

export type RateObservationStatus = (typeof RateObservationStatus)[keyof typeof RateObservationStatus];

/** entity مشاهده نرخ. */
export interface RateObservation {
  readonly id: string;
  /** تهی = نرخ عمومی پلتفرم. */
  readonly organizationId: string | null;
  readonly metalCode: string;
  readonly finenessBasis: number;
  /** گرم‌به‌ریال، decimal string (NUMERIC). */
  readonly pricePerGramRial: string;
  readonly sourceCode: string;
  readonly observedAt: Date;
  readonly validFrom: Date;
  readonly validUntil: Date | null;
  readonly approvedBy: string | null;
  readonly status: RateObservationStatus;
}

/** ورودی ثبت مشاهده نرخ. */
export interface RecordRateObservationInput {
  id: string;
  organizationId?: string | null | undefined;
  metalCode: string;
  finenessBasis: number;
  pricePerGramRial: string;
  sourceCode: string;
  observedAt?: Date | undefined;
  validFrom?: Date | undefined;
  validUntil?: Date | null | undefined;
}

/** ثبت مشاهده نرخ (وضعیت اولیه pending). */
export function recordRateObservation(input: RecordRateObservationInput): RateObservation {
  if (input.metalCode.trim().length === 0 || input.sourceCode.trim().length === 0) {
    throw new PricingError('INVALID_OBSERVATION', 'کد فلز و منبع نرخ الزامی است.', 400);
  }
  if (!Number.isInteger(input.finenessBasis) || input.finenessBasis < 1 || input.finenessBasis > 1000) {
    throw new PricingError('INVALID_FINENESS', 'مبنای عیار باید عدد صحیح ۱ تا ۱۰۰۰ باشد.', 400);
  }
  const price = assertPositiveMoney(input.pricePerGramRial, 'pricePerGramRial');
  const observedAt = input.observedAt ?? new Date();
  const validFrom = input.validFrom ?? observedAt;
  if (input.validUntil !== null && input.validUntil !== undefined && input.validUntil <= validFrom) {
    throw new PricingError('INVALID_WINDOW', 'پایان اعتبار باید بعد از شروع اعتبار باشد.', 400);
  }
  return {
    id: input.id,
    organizationId: input.organizationId ?? null,
    metalCode: input.metalCode.trim(),
    finenessBasis: input.finenessBasis,
    pricePerGramRial: price,
    sourceCode: input.sourceCode.trim(),
    observedAt,
    validFrom,
    validUntil: input.validUntil ?? null,
    approvedBy: null,
    status: RateObservationStatus.Pending,
  };
}

/** تأیید مشاهده نرخ. */
export function approveRateObservation(
  observation: RateObservation,
  approvedBy: string,
): RateObservation {
  if (observation.status !== RateObservationStatus.Pending) {
    throw new PricingError('OBSERVATION_STATE', 'فقط مشاهده pending قابل تأیید است.', 409);
  }
  if (approvedBy.trim().length === 0) {
    throw new PricingError('APPROVER_REQUIRED', 'تأییدکننده الزامی است.', 400);
  }
  return { ...observation, approvedBy, status: RateObservationStatus.Approved };
}

/** رد مشاهده نرخ. */
export function rejectRateObservation(observation: RateObservation): RateObservation {
  if (observation.status !== RateObservationStatus.Pending) {
    throw new PricingError('OBSERVATION_STATE', 'فقط مشاهده pending قابل رد است.', 409);
  }
  return { ...observation, status: RateObservationStatus.Rejected };
}

/** آیا مشاهده در لحظه داده‌شده معتبر است؟ */
export function isObservationValidAt(observation: RateObservation, at: Date): boolean {
  if (observation.status !== RateObservationStatus.Approved) return false;
  if (at < observation.validFrom) return false;
  if (observation.validUntil !== null && at > observation.validUntil) return false;
  return true;
}
