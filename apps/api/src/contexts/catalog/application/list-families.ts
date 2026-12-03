/**
 * Catalog context — use case «فهرست خانواده‌های محصول سازمان».
 */

import type { FamilyRepository } from './ports.js';

/** وابستگی‌های use case فهرست خانواده‌ها. */
export interface ListFamiliesDeps {
  familyRepository: FamilyRepository;
}

/** ورودی use case. */
export interface ListFamiliesInput {
  organizationId: string;
}

/** خروجی use case. */
export interface ListFamiliesOutput {
  items: {
    id: string;
    code: string;
    name: string;
    description: string;
    isActive: boolean;
    createdAt: Date;
  }[];
}

/** اجرای use case فهرست خانواده‌های محصول. */
export async function listFamilies(
  deps: ListFamiliesDeps,
  input: ListFamiliesInput,
): Promise<ListFamiliesOutput> {
  const families = await deps.familyRepository.listByOrganization(input.organizationId);
  return {
    items: families.map((family) => ({
      id: family.id,
      code: family.code,
      name: family.name,
      description: family.description,
      isActive: family.isActive,
      createdAt: family.createdAt,
    })),
  };
}
