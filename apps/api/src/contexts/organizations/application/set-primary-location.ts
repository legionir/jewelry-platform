/**
 * Organizations context — use case «تعیین شعبه اصلی».
 *
 * قید دامنه: فقط یک شعبه اصلی. repository مسئول غیراصلی‌کردن بقیه شعبه‌هاست.
 */

import { LocationNotFoundError, OrganizationNotFoundError } from '../domain/errors.js';
import type { LocationRepository, OrganizationRepository } from './ports.js';

/** وابستگی‌های use case تعیین شعبه اصلی. */
export interface SetPrimaryLocationDeps {
  organizationRepository: OrganizationRepository;
  locationRepository: LocationRepository;
}

/** اجرای use case تعیین شعبه اصلی. */
export async function setPrimaryLocation(
  deps: SetPrimaryLocationDeps,
  organizationId: string,
  locationId: string,
): Promise<void> {
  const organization = await deps.organizationRepository.findById(organizationId);
  if (organization === null) {
    throw new OrganizationNotFoundError(organizationId);
  }

  const location = await deps.locationRepository.findById(organizationId, locationId);
  if (location === null) {
    throw new LocationNotFoundError(locationId);
  }

  await deps.locationRepository.setPrimary(organizationId, locationId);
}
