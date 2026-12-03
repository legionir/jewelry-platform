/**
 * Organizations context — use case «فهرست قابلیت‌های سازمان».
 */

import { OrganizationNotFoundError } from '../domain/errors.js';
import type { CapabilityRepository, OrganizationRepository } from './ports.js';

/** وابستگی‌های use case فهرست قابلیت‌ها. */
export interface ListCapabilitiesDeps {
  organizationRepository: OrganizationRepository;
  capabilityRepository: CapabilityRepository;
}

/** اجرای use case فهرست قابلیت‌ها. */
export async function listCapabilities(
  deps: ListCapabilitiesDeps,
  organizationId: string,
): Promise<
  Array<{
    id: string;
    capability: string;
    grantedAt: Date;
  }>
> {
  const organization = await deps.organizationRepository.findById(organizationId);
  if (organization === null) {
    throw new OrganizationNotFoundError(organizationId);
  }

  const capabilities = await deps.capabilityRepository.listByOrganization(organizationId);
  return capabilities.map((record) => ({
    id: record.id,
    capability: record.capability,
    grantedAt: record.grantedAt,
  }));
}
