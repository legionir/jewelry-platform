/**
 * Financial Accounting context — use case «موجودی طرف‌حساب».
 */

import { computePartyBalance } from '../domain/party-subledger.js';
import type { PartyLedgerRepository } from './ports.js';

/** وابستگی‌های use case موجودی طرف‌حساب. */
export interface GetPartyBalanceDeps {
  partyLedgerRepository: PartyLedgerRepository;
}

/** ورودی use case موجودی طرف‌حساب. */
export interface GetPartyBalanceInput {
  organizationId: string;
  partyId: string;
}

/** محاسبه موجودی خالص طرف‌حساب از زیرمجموعه. */
export async function getPartyBalance(
  deps: GetPartyBalanceDeps,
  input: GetPartyBalanceInput,
): Promise<string> {
  const entries = await deps.partyLedgerRepository.listByParty(input.organizationId, input.partyId);
  return computePartyBalance(entries);
}