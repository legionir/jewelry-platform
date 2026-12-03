/**
 * Organizations context — use case «خواندن سازمان».
 */

import { OrganizationNotFoundError } from '../domain/errors.js';
import type { OrganizationRepository } from './ports.js';

/** وابستگی‌های use case خواندن سازمان. */
export interface GetOrganizationDeps {
  organizationRepository: OrganizationRepository;
}

/** خروجی use case (کل entity سازمان). */
export type GetOrganizationOutput = {
  id: string;
  name: string;
  slug: string;
  type: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

/** اجرای use case خواندن سازمان با شناسه. */
export async function getOrganization(
  deps: GetOrganizationDeps,
  id: string,
): Promise<GetOrganizationOutput> {
  const organization = await deps.organizationRepository.findById(id);
  if (organization === null) {
    throw new OrganizationNotFoundError(id);
  }
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    type: organization.type,
    status: organization.status,
    createdAt: organization.createdAt,
    updatedAt: organization.updatedAt,
  };
}
