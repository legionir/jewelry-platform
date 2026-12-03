/**
 * Parties context — use case «دریافت طرف حساب».
 */

import { PartyNotFoundError } from '../domain/errors.js';
import type { Party } from '../domain/party.js';
import type { PartyRepository } from './ports.js';

/** وابستگی‌های use case دریافت طرف حساب. */
export interface GetPartyDeps {
  partyRepository: PartyRepository;
}

/** دریافت یک طرف حساب با شناسه. */
export async function getParty(deps: GetPartyDeps, id: string): Promise<Party> {
  const party = await deps.partyRepository.findById(id);
  if (party === null) {
    throw new PartyNotFoundError(id);
  }
  return party;
}
