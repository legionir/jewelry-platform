/**
 * Catalog context — use case «فهرست دسته‌بندی‌های سازمان».
 */

import { paginateCursor } from '../../../common-api/pagination.js';
import type { CursorPage, CursorPagingInput } from '../../../common-api/pagination.js';
import type { CategoryRepository } from './ports.js';

/** وابستگی‌های use case فهرست دسته‌بندی‌ها. */
export interface ListCategoriesDeps {
  categoryRepository: CategoryRepository;
}

/** ورودی use case. */
export interface ListCategoriesInput {
  organizationId: string;
  /** در صورت داده شدن، فقط دسته‌بندی‌های این برند برمی‌گردد. */
  brandId?: string;
  /** صفحه‌بندی کرسری اختیاری؛ بدون آن همه آیتم‌ها برمی‌گردد. */
  paging?: CursorPagingInput | undefined;
}

/** خروجی use case. */
export interface ListCategoriesOutput extends CursorPage<{
  id: string;
  brandId: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  createdAt: Date;
}> {}

/** اجرای use case فهرست دسته‌بندی‌ها. */
export async function listCategories(
  deps: ListCategoriesDeps,
  input: ListCategoriesInput,
): Promise<ListCategoriesOutput> {
  const categories = await deps.categoryRepository.listByOrganization(
    input.organizationId,
    input.brandId,
  );
  const dtos = categories.map((category) => ({
    id: category.id,
    brandId: category.brandId,
    code: category.code,
    name: category.name,
    description: category.description,
    isActive: category.isActive,
    createdAt: category.createdAt,
  }));
  return paginateCursor(dtos, input.paging);
}
