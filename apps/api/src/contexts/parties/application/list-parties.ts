/**
 * Parties context — use case «فهرست طرف‌های حساب» با فیلتر نوع و صفحه‌بندی.
 */

import { paginate, type Page } from '../../../common-api/pagination.js';
import type { Party, PartyType } from '../domain/party.js';
import type { PartyRepository } from './ports.js';

/** وابستگی‌های use case فهرست طرف‌های حساب. */
export interface ListPartiesDeps {
  partyRepository: PartyRepository;
}

/** ورودی use case. */
export interface ListPartiesInput {
  organizationId: string;
  type?: PartyType;
  page?: number;
  pageSize?: number;
}

/** فهرست طرف‌های حساب یک سازمان با فیلتر نوع و صفحه‌بندی. */
export async function listParties(
  deps: ListPartiesDeps,
  input: ListPartiesInput,
): Promise<Page<Party>> {
  const all = await deps.partyRepository.findByOrganization(
    input.organizationId,
    input.type,
  );
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 20;
  return paginate(all, page, pageSize);
}
