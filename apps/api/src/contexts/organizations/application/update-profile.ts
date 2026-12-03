/**
 * Organizations context — use case «به‌روزرسانی پروفایل سازمان».
 *
 * فقط فیلدهای name/type/status قابل تغییرند؛ slug پس از ایجاد تغییر نمی‌کند
 * (شناسه پایدار برای URL و ارجاع‌های خارجی).
 */

import {
  createOrganization,
  ORGANIZATION_STATUSES,
  ORGANIZATION_TYPES,
  OrganizationStatus,
  OrganizationType,
} from '../domain/organization.js';
import {
  InvalidOrganizationStatusError,
  InvalidOrganizationTypeError,
  OrganizationNotFoundError,
} from '../domain/errors.js';
import type { Clock, OrganizationProfilePatch, OrganizationRepository } from './ports.js';

/** وابستگی‌های use case به‌روزرسانی پروفایل. */
export interface UpdateProfileDeps {
  organizationRepository: OrganizationRepository;
  clock: Clock;
}

/** ورودی use case (همه فیلدها اختیاری). */
export interface UpdateProfileInput {
  name?: string;
  type?: string;
  status?: string;
}

/** اجرای use case به‌روزرسانی پروفایل. */
export async function updateProfile(
  deps: UpdateProfileDeps,
  id: string,
  input: UpdateProfileInput,
): Promise<void> {
  const existing = await deps.organizationRepository.findById(id);
  if (existing === null) {
    throw new OrganizationNotFoundError(id);
  }

  const patch: OrganizationProfilePatch = {};
  if (input.name !== undefined) {
    // اعتبارسنجی نام از طریق بازسازی entity با همان slug انجام می‌شود.
    createOrganization({
      id: existing.id,
      name: input.name,
      slug: existing.slug,
      type: existing.type,
    });
    patch.name = input.name;
  }
  if (input.type !== undefined) {
    if (!ORGANIZATION_TYPES.includes(input.type as OrganizationType)) {
      throw new InvalidOrganizationTypeError(input.type);
    }
    patch.type = input.type as OrganizationType;
  }
  if (input.status !== undefined) {
    if (!ORGANIZATION_STATUSES.includes(input.status as OrganizationStatus)) {
      throw new InvalidOrganizationStatusError(input.status);
    }
    patch.status = input.status as OrganizationStatus;
  }

  if (Object.keys(patch).length > 0) {
    await deps.organizationRepository.updateProfile(id, patch);
    void deps.clock.now();
  }
}
