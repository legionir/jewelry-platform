/**
 * Organizations context — use case «فهرست شعبه‌های سازمان».
 */

import { OrganizationNotFoundError } from '../domain/errors.js';
import type { LocationRepository, OrganizationRepository } from './ports.js';

/** وابستگی‌های use case فهرست شعبه‌ها. */
export interface ListLocationsDeps {
  organizationRepository: OrganizationRepository;
  locationRepository: LocationRepository;
}

/** اجرای use case فهرست شعبه‌ها. */
export async function listLocations(
  deps: ListLocationsDeps,
  organizationId: string,
): Promise<
  Array<{
    id: string;
    name: string;
    address: string | null;
    city: string | null;
    province: string | null;
    isPrimary: boolean;
  }>
> {
  const organization = await deps.organizationRepository.findById(organizationId);
  if (organization === null) {
    throw new OrganizationNotFoundError(organizationId);
  }

  const locations = await deps.locationRepository.listByOrganization(organizationId);
  return locations.map((location) => ({
    id: location.id,
    name: location.name,
    address: location.address,
    city: location.city,
    province: location.province,
    isPrimary: location.isPrimary,
  }));
}
