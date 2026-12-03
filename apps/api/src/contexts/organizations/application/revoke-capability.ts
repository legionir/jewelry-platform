/**
 * Organizations context — use case «سلب قابلیت».
 */

import { revokeCapability } from '../domain/capability.js';
import { OrganizationNotFoundError } from '../domain/errors.js';
import type { CapabilityRepository, OrganizationRepository } from './ports.js';

/** وابستگی‌های use case سلب قابلیت. */
export interface RevokeCapabilityDeps {
  organizationRepository: OrganizationRepository;
  capabilityRepository: CapabilityRepository;
}

/** ورودی use case. */
export interface RevokeCapabilityInput {
  organizationId: string;
  capability: string;
}

/** خروجی use case. */
export interface RevokeCapabilityOutput {
  organizationId: string;
  capability: string;
  revoked: boolean;
}

/** اجرای use case سلب قابلیت (idempotent). */
export async function revokeCapabilityUseCase(
  deps: RevokeCapabilityDeps,
  input: RevokeCapabilityInput,
): Promise<RevokeCapabilityOutput> {
  const organization = await deps.organizationRepository.findById(input.organizationId);
  if (organization === null) {
    throw new OrganizationNotFoundError(input.organizationId);
  }

  const capability = revokeCapability(input.organizationId, input.capability);
  const revoked = await deps.capabilityRepository.revoke(input.organizationId, capability);
  return {
    organizationId: input.organizationId,
    capability,
    revoked,
  };
}
