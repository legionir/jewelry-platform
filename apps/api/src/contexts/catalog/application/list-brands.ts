/**
 * Catalog context — use case «فهرست برندهای سازمان».
 */

import { paginateCursor } from '../../../common-api/pagination.js';
import type { CursorPage, CursorPagingInput } from '../../../common-api/pagination.js';
import type { BrandRepository } from './ports.js';

/** وابستگی‌های use case فهرست برندها. */
export interface ListBrandsDeps {
  brandRepository: BrandRepository;
}

/** ورودی use case. */
export interface ListBrandsInput {
  organizationId: string;
  /** صفحه‌بندی کرسری اختیاری؛ بدون آن همه آیتم‌ها برمی‌گردد. */
  paging?: CursorPagingInput | undefined;
}

/** خروجی use case. */
export interface ListBrandsOutput extends CursorPage<{
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  createdAt: Date;
}> {}

/** اجرای use case فهرست برندها. */
export async function listBrands(
  deps: ListBrandsDeps,
  input: ListBrandsInput,
): Promise<ListBrandsOutput> {
  const brands = await deps.brandRepository.listByOrganization(input.organizationId);
  const dtos = brands.map((brand) => ({
    id: brand.id,
    code: brand.code,
    name: brand.name,
    description: brand.description,
    isActive: brand.isActive,
    createdAt: brand.createdAt,
  }));
  return paginateCursor(dtos, input.paging);
}
