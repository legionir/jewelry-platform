/**
 * Catalog context — use case «فهرست طرح‌ها» (با فیلتر اختیاری خانواده).
 */

import { FamilyNotFoundError } from '../domain/errors.js';
import { paginateCursor } from '../../../common-api/pagination.js';
import type { CursorPage, CursorPagingInput } from '../../../common-api/pagination.js';
import type { DesignRepository, FamilyRepository } from './ports.js';

/** وابستگی‌های use case فهرست طرح‌ها. */
export interface ListDesignsDeps {
  designRepository: DesignRepository;
  familyRepository: FamilyRepository;
}

/** ورودی use case. */
export interface ListDesignsInput {
  organizationId: string;
  /** در صورت داده شدن، فقط طرح‌های این خانواده برگردانده می‌شود. */
  familyId?: string;
  /** صفحه‌بندی کرسری اختیاری؛ بدون آن همه آیتم‌ها برمی‌گردد. */
  paging?: CursorPagingInput | undefined;
}

/** خروجی use case. */
export interface ListDesignsOutput extends CursorPage<{
  id: string;
  familyId: string;
  code: string;
  name: string;
  defaultFineness: number;
  defaultWeightG: string;
  isActive: boolean;
  createdAt: Date;
}> {}

/** اجرای use case فهرست طرح‌ها. */
export async function listDesigns(
  deps: ListDesignsDeps,
  input: ListDesignsInput,
): Promise<ListDesignsOutput> {
  if (input.familyId !== undefined) {
    const family = await deps.familyRepository.findById(input.organizationId, input.familyId);
    if (family === null) {
      throw new FamilyNotFoundError(input.familyId);
    }
  }
  const designs = await deps.designRepository.listByOrganization(
    input.organizationId,
    input.familyId,
  );
  const dtos = designs.map((design) => ({
    id: design.id,
    familyId: design.familyId,
    code: design.code,
    name: design.name,
    defaultFineness: design.defaultFineness,
    defaultWeightG: design.defaultWeightG,
    isActive: design.isActive,
    createdAt: design.createdAt,
  }));
  return paginateCursor(dtos, input.paging);
}
