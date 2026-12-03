/**
 * Network context — use case «لغو موافقت اشتراک داده».
 *
 * لغو فوری است: entity با revokedAt پرشده ذخیره می‌شود و hasActiveConsent
 * بلافاصله false می‌شود. فقط مالک داده مجاز است.
 */

import { revokeConsent } from '../domain/consent.js';
import { ConsentNotFoundError, NotDataOwnerError } from '../domain/errors.js';
import type { Clock, ConsentRepository } from './ports.js';

/** وابستگی‌های use case لغو موافقت. */
export interface RevokeConsentDeps {
  consentRepository: ConsentRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface RevokeConsentInput {
  consentId: string;
  /** سازمان درخواست‌کننده لغو؛ باید مالک داده باشد. */
  organizationId: string;
}

/** خروجی use case. */
export interface RevokeConsentOutput {
  id: string;
  relationshipId: string;
  ownerOrganizationId: string;
  consumerOrganizationId: string;
  scope: string;
  grantedAt: Date;
  revokedAt: Date | null;
  expiresAt: Date | null;
  /** وضعیت بلافاصله پس از لغو — همیشه false. */
  active: boolean;
}

/** اجرای use case لغو موافقت (فوری). */
export async function revokeConsentUseCase(
  deps: RevokeConsentDeps,
  input: RevokeConsentInput,
): Promise<RevokeConsentOutput> {
  const existing = await deps.consentRepository.findById(input.consentId);
  if (existing === null) {
    throw new ConsentNotFoundError(input.consentId);
  }
  if (existing.ownerOrganizationId !== input.organizationId) {
    throw new NotDataOwnerError(input.organizationId, existing.ownerOrganizationId);
  }
  const revoked = revokeConsent(existing, input.organizationId, deps.clock.now());
  const saved = await deps.consentRepository.update(revoked);
  return {
    id: saved.id,
    relationshipId: saved.relationshipId,
    ownerOrganizationId: saved.ownerOrganizationId,
    consumerOrganizationId: saved.consumerOrganizationId,
    scope: saved.scope,
    grantedAt: saved.grantedAt,
    revokedAt: saved.revokedAt,
    expiresAt: saved.expiresAt,
    active: false,
  };
}