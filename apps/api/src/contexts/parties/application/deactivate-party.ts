/**
 * Parties context — use case «غیرفعال‌سازی طرف حساب».
 */

import { deactivateParty } from '../domain/party.js';
import { PartyNotFoundError } from '../domain/errors.js';
import type { Party } from '../domain/party.js';
import type { PartyRepository, Clock } from './ports.js';

/** وابستگی‌های use case غیرفعال‌سازی. */
export interface DeactivatePartyDeps {
  partyRepository: PartyRepository;
  clock: Clock;
}

/** غیرفعال‌سازی طرف حساب (نرم). */
export async function deactivatePartyUseCase(
  deps: DeactivatePartyDeps,
  id: string,
): Promise<Party> {
  const existing = await deps.partyRepository.findById(id);
  if (existing === null) {
    throw new PartyNotFoundError(id);
  }
  const updated = deactivateParty(existing, deps.clock.now());
  return deps.partyRepository.update(updated);
}
