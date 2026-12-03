/**
 * Organizations context — use case «اعطای قابلیت».
 */

import { grantCapability } from '../domain/capability.js';
import { OrganizationNotFoundError } from '../domain/errors.js';
import type { Clock, CapabilityRepository, IdGenerator, OrganizationRepository } from './ports.js';

/** وابستگی‌های use case اعطای قابلیت. */
export interface GrantCapabilityDeps {
  organizationRepository: OrganizationRepository;
  capabilityRepository: CapabilityRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface GrantCapabilityInput {
  organizationId: string;
  capability: string;
}

/** خروجی use case. */
export interface GrantCapabilityOutput {
  id: string;
  organizationId: string;
  capability: string;
  grantedAt: Date;
}

/** اجرای use case اعطای قابلیت (idempotent). */
export async function grantCapabilityUseCase(
  deps: GrantCapabilityDeps,
  input: GrantCapabilityInput,
): Promise<GrantCapabilityOutput> {
  const organization = await deps.organizationRepository.findById(input.organizationId);
  if (organization === null) {
    throw new OrganizationNotFoundError(input.organizationId);
  }

  const record = grantCapability({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    capability: input.capability,
    grantedAt: deps.clock.now(),
  });

  const saved = await deps.capabilityRepository.grant(record);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    capability: saved.capability,
    grantedAt: saved.grantedAt,
  };
}
