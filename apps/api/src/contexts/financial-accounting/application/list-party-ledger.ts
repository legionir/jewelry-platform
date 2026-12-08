/**
 * Financial Accounting context — use case «فهرست زیرمجموعهٔ طرف‌حساب».
 */

import type { PartyLedgerEntry } from '../domain/party-subledger.js';
import type { PartyLedgerRepository } from './ports.js';

/** وابستگی‌های use case فهرست زیرمجموعه. */
export interface ListPartyLedgerDeps {
  partyLedgerRepository: PartyLedgerRepository;
}

/** ورودی use case فهرست زیرمجموعه. */
export interface ListPartyLedgerInput {
  organizationId: string;
  partyId: string;
}

/** فهرست ورودی‌های زیرمجموعهٔ یک طرف‌حساب. */
export async function listPartyLedger(
  deps: ListPartyLedgerDeps,
  input: ListPartyLedgerInput,
): Promise<PartyLedgerEntry[]> {
  return deps.partyLedgerRepository.listByParty(input.organizationId, input.partyId);
}