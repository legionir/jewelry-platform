/**
 * Production — use case «ساخت پروفایل استادکار/پیمانکار».
 */

import { createKarigar, type KarigarProfile, type KarigarType } from '../domain/karigar.js';
import type { OperationType } from '../domain/routing.js';
import { DuplicateKarigarCodeError } from '../domain/errors.js';
import type { Clock, IdGenerator, KarigarRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case ساخت پروفایل. */
export interface CreateKarigarDeps extends RecordProductionAuditDeps {
  karigarRepository: KarigarRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ساخت پروفایل. */
export interface CreateKarigarInput {
  organizationId: string;
  code: string;
  name: string;
  type: KarigarType;
  phone?: string | null;
  skills?: readonly OperationType[];
  actorId: string;
}

/** ساخت پروفایل استادکار/پیمانکار و ثبت audit. */
export async function createKarigarUseCase(
  deps: CreateKarigarDeps,
  input: CreateKarigarInput,
): Promise<KarigarProfile> {
  const existing = await deps.karigarRepository.findByCode(input.organizationId, input.code);
  if (existing !== null) {
    throw new DuplicateKarigarCodeError(input.code);
  }

  const profile = createKarigar({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    name: input.name,
    type: input.type,
    phone: input.phone ?? null,
    skills: input.skills ?? [],
    createdAt: deps.clock.now(),
  });

  await deps.karigarRepository.create(profile);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'karigar.created',
    entityType: 'karigar',
    entityId: profile.id,
    actorId: input.actorId,
    details: { code: profile.code, type: profile.type },
  });
  return profile;
}
