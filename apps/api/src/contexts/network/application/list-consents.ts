/**
 * Network context — use case «فهرست موافقت‌ها».
 *
 * tenant isolation: فهرست به سازمان جاری محدود می‌شود (مالک یا مصرف‌کننده).
 */

import type { DataShareConsent } from '../domain/consent.js';
import { hasActiveConsent } from '../domain/consent.js';
import type { Clock, ConsentRepository } from './ports.js';

/** وابستگی‌های use case فهرست موافقت‌ها. */
export interface ListConsentsDeps {
  consentRepository: ConsentRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface ListConsentsInput {
  organizationId: string;
  relationshipId?: string;
}

/** خروجی use case. */
export interface ListConsentsOutput {
  items: Array<{
    consent: DataShareConsent;
    active: boolean;
  }>;
}

/** اجرای use case فهرست موافقت‌های سازمان جاری. */
export async function listConsents(
  deps: ListConsentsDeps,
  input: ListConsentsInput,
): Promise<ListConsentsOutput> {
  const owned = await deps.consentRepository.listForOwner(input.organizationId);
  const all = input.relationshipId === undefined
    ? owned
    : owned.filter((consent) => consent.relationshipId === input.relationshipId);
  const now = deps.clock.now();
  return {
    items: all.map((consent) => ({ consent, active: hasActiveConsent(consent, now) })),
  };
}