/**
 * Organizations context — use case «افزودن شعبه».
 */

import { createLocation } from '../domain/location.js';
import { OrganizationNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, LocationRepository, OrganizationRepository } from './ports.js';

/** وابستگی‌های use case افزودن شعبه. */
export interface AddLocationDeps {
  organizationRepository: OrganizationRepository;
  locationRepository: LocationRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface AddLocationInput {
  organizationId: string;
  name: string;
  address?: string | null;
  city?: string | null;
  province?: string | null;
  isPrimary?: boolean;
}

/** خروجی use case. */
export interface AddLocationOutput {
  id: string;
  organizationId: string;
  name: string;
  address: string | null;
  city: string | null;
  province: string | null;
  isPrimary: boolean;
}

/** اجرای use case افزودن شعبه. */
export async function addLocation(
  deps: AddLocationDeps,
  input: AddLocationInput,
): Promise<AddLocationOutput> {
  const organization = await deps.organizationRepository.findById(input.organizationId);
  if (organization === null) {
    throw new OrganizationNotFoundError(input.organizationId);
  }

  const location = createLocation({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    name: input.name,
    address: input.address ?? null,
    city: input.city ?? null,
    province: input.province ?? null,
    isPrimary: input.isPrimary ?? false,
    createdAt: deps.clock.now(),
  });

  const saved = await deps.locationRepository.create(location);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    name: saved.name,
    address: saved.address,
    city: saved.city,
    province: saved.province,
    isPrimary: saved.isPrimary,
  };
}
