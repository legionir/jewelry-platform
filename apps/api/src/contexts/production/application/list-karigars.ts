/**
 * Production — use case «فهرست پروفایل‌های استادکار/پیمانکار».
 */

import type { KarigarProfile, KarigarType } from '../domain/karigar.js';
import type { OperationType } from '../domain/routing.js';
import type { KarigarRepository } from './ports.js';

/** وابستگی‌های use case فهرست پروفایل‌ها. */
export interface ListKarigarsDeps {
  karigarRepository: KarigarRepository;
}

/** ورودی use case فهرست پروفایل‌ها. */
export interface ListKarigarsInput {
  organizationId: string;
  type?: KarigarType;
  skill?: OperationType;
  active?: boolean;
  limit?: number;
  offset?: number;
}

/** فهرست پروفایل‌های سازمان جاری با فیلتر اختیاری. */
export async function listKarigars(
  deps: ListKarigarsDeps,
  input: ListKarigarsInput,
): Promise<{ items: KarigarProfile[]; total: number }> {
  return deps.karigarRepository.listByOrganization(input.organizationId, {
    ...(input.type === undefined ? {} : { type: input.type }),
    ...(input.skill === undefined ? {} : { skill: input.skill }),
    ...(input.active === undefined ? {} : { active: input.active }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}
