/**
 * Pricing context — use caseهای مشاهدات نرخ.
 */

import {
  approveRateObservation,
  isObservationValidAt,
  recordRateObservation,
  rejectRateObservation,
  type RateObservation,
} from '../domain/rate-observation.js';
import { DocumentNotFoundError } from '../domain/errors.js';

/** پورت ذخیره مشاهدات نرخ. */
export interface RateObservationRepository {
  create(observation: RateObservation): Promise<RateObservation>;
  findById(id: string): Promise<RateObservation | null>;
  listValidAt(organizationId: string | null, metalCode: string, at: Date): Promise<RateObservation[]>;
  update(observation: RateObservation): Promise<RateObservation>;
}

/** وابستگی‌های مشترک. */
export interface RateObservationDeps {
  observationRepository: RateObservationRepository;
  idGenerator: { generate(): string };
}

/** ثبت مشاهده نرخ جدید. */
export async function recordRateObservationUseCase(
  deps: RateObservationDeps,
  input: {
    organizationId?: string | null | undefined;
    metalCode: string;
    finenessBasis: number;
    pricePerGramRial: string;
    sourceCode: string;
    validUntil?: Date | null | undefined;
  },
): Promise<RateObservation> {
  return deps.observationRepository.create(
    recordRateObservation({
      id: deps.idGenerator.generate(),
      organizationId: input.organizationId ?? null,
      metalCode: input.metalCode,
      finenessBasis: input.finenessBasis,
      pricePerGramRial: input.pricePerGramRial,
      sourceCode: input.sourceCode,
      validUntil: input.validUntil ?? null,
    }),
  );
}

/** تأیید مشاهده نرخ. */
export async function approveRateObservationUseCase(
  deps: RateObservationDeps,
  input: { id: string; approvedBy: string },
): Promise<RateObservation> {
  const existing = await deps.observationRepository.findById(input.id);
  if (existing === null) throw new DocumentNotFoundError('RateObservation', input.id);
  return deps.observationRepository.update(approveRateObservation(existing, input.approvedBy));
}

/** رد مشاهده نرخ. */
export async function rejectRateObservationUseCase(
  deps: RateObservationDeps,
  input: { id: string },
): Promise<RateObservation> {
  const existing = await deps.observationRepository.findById(input.id);
  if (existing === null) throw new DocumentNotFoundError('RateObservation', input.id);
  return deps.observationRepository.update(rejectRateObservation(existing));
}

/** جدیدترین مشاهده معتبر سازمان/عمومی برای فلز در لحظه. */
export async function latestValidObservationUseCase(
  deps: RateObservationDeps,
  input: { organizationId: string | null; metalCode: string; at: Date },
): Promise<RateObservation | null> {
  const org = await deps.observationRepository.listValidAt(input.organizationId, input.metalCode, input.at);
  const pub = input.organizationId === null ? [] : await deps.observationRepository.listValidAt(null, input.metalCode, input.at);
  const all = [...org, ...pub].filter((o) => isObservationValidAt(o, input.at));
  all.sort((a, b) => b.observedAt.getTime() - a.observedAt.getTime());
  return all[0] ?? null;
}
