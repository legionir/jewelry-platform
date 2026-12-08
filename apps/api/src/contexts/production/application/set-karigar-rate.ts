/**
 * Production — use case «ثبت نرخ اجرت استادکار/پیمانکار».
 */

import { setKarigarRate, type KarigarProfile, type RateUnit } from '../domain/karigar.js';
import type { OperationType } from '../domain/routing.js';
import { KarigarNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, KarigarRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case ثبت نرخ. */
export interface SetKarigarRateDeps extends RecordProductionAuditDeps {
  karigarRepository: KarigarRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ثبت نرخ. */
export interface SetKarigarRateInput {
  organizationId: string;
  karigarId: string;
  operationType: OperationType;
  amount: string;
  unit: RateUnit;
  effectiveFrom: Date;
  validTo?: Date | null;
  actorId: string;
}

/** ثبت نرخ اجرت برای یک عملیات و ثبت audit. */
export async function setKarigarRateUseCase(
  deps: SetKarigarRateDeps,
  input: SetKarigarRateInput,
): Promise<KarigarProfile> {
  const profile = await deps.karigarRepository.findById(input.organizationId, input.karigarId);
  if (profile === null) {
    throw new KarigarNotFoundError(input.karigarId);
  }

  const updated = setKarigarRate(profile, {
    operationType: input.operationType,
    amount: input.amount,
    unit: input.unit,
    effectiveFrom: input.effectiveFrom,
    validTo: input.validTo ?? null,
  });

  await deps.karigarRepository.save(updated);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'karigar.rate_set',
    entityType: 'karigar',
    entityId: updated.id,
    actorId: input.actorId,
    details: { operationType: input.operationType, amount: input.amount, unit: input.unit },
  });
  return updated;
}
