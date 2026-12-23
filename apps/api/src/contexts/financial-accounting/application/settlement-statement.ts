/**
 * Financial Accounting context — use case «صورت‌حساب تسویه» (فقط خواندنی).
 *
 * این گزارش تعهدی/platform settlement نیست؛ فقط نمای خواندنی زیرمجموعهٔ
 * طرف‌حساب (ورودی‌های ثبت‌شده) با ماندهٔ آغاز/پایان است.
 */

import { buildSettlementStatement } from '../domain/settlement.js';
import type { SettlementStatement } from '../domain/settlement.js';
import type { PartyLedgerRepository } from './ports.js';

/** وابستگی‌های صورت‌حساب تسویه. */
export interface SettlementStatementDeps {
  partyLedgerRepository: PartyLedgerRepository;
}

/** ورودی صورت‌حساب تسویه. */
export interface SettlementStatementInput {
  organizationId: string;
  partyId: string;
  from?: string;
  to?: string;
}

/** ساخت صورت‌حساب تسویه برای یک طرف‌حساب. */
export async function getSettlementStatement(
  deps: SettlementStatementDeps,
  input: SettlementStatementInput,
): Promise<SettlementStatement> {
  const entries = await deps.partyLedgerRepository.listByParty(input.organizationId, input.partyId);
  return buildSettlementStatement({
    partyId: input.partyId,
    entries,
    ...(input.from !== undefined ? { from: input.from } : {}),
    ...(input.to !== undefined ? { to: input.to } : {}),
  });
}
