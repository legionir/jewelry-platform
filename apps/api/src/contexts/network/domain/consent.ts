/**
 * Network context — entity «موافقت اشتراک داده» (DataShareConsent).
 *
 * قاعده کلیدی (غیرقابل مذاکره):
 *   «لغو consent فوری اثر می‌گذارد» — به‌محض revokeConsent، hasActiveConsent
 *   مقدار false برمی‌گرداند و دسترسی داده بلافاصله قطع می‌شود. هیچ کش یا
 *   delayed job در این مسیر وجود ندارد؛ تصمیم دسترسی همیشه از وضعیت فعلی
 *   entity گرفته می‌شود.
 *
 * قاعده مالکیت:
 *   فقط مالک داده (ownerOrganizationId) می‌تواند consent بدهد یا آن را لغو کند.
 */

import {
  ConsentExpiredError,
  ConsentRevokedError,
  NotDataOwnerError,
} from './errors.js';

/** scopeهای استاندارد اشتراک داده. */
export const CONSENT_SCOPES = ['catalog:read', 'price:read', 'contact:read'] as const;
export type ConsentScope = (typeof CONSENT_SCOPES)[number];

/** entity موافقت اشتراک داده. */
export interface DataShareConsent {
  readonly id: string;
  readonly relationshipId: string;
  readonly ownerOrganizationId: string;
  readonly consumerOrganizationId: string;
  readonly scope: ConsentScope;
  readonly grantedAt: Date;
  readonly revokedAt: Date | null;
  /** انقضای اختیاری؛ null یعنی بدون انقضا. */
  readonly expiresAt: Date | null;
}

/** داده لازم برای صدور موافقت جدید. */
export interface GrantConsentInput {
  id: string;
  relationshipId: string;
  ownerOrganizationId: string;
  consumerOrganizationId: string;
  scope: ConsentScope;
  grantedAt?: Date;
  expiresAt?: Date | null;
}

/** آیا مقدار، scope معتبر است؟ */
export function isValidConsentScope(value: unknown): value is ConsentScope {
  return typeof value === 'string' && (CONSENT_SCOPES as readonly string[]).includes(value);
}

/** assert مالکیت داده؛ در غیر این صورت NotDataOwnerError. */
export function assertDataOwner(consent: DataShareConsent, organizationId: string): void {
  if (consent.ownerOrganizationId !== organizationId) {
    throw new NotDataOwnerError(organizationId, consent.ownerOrganizationId);
  }
}

/**
 * موافقت فعال = granted و نه revoked و نه منقضی.
 *
 * این تابع تنها منبع تصمیم دسترسی است و وضعیت را در لحظه فراخوانی می‌خواند؛
 * بنابراین revokeConsent بلافاصله نتیجه را false می‌کند.
 */
export function hasActiveConsent(consent: DataShareConsent, now: Date = new Date()): boolean {
  if (consent.revokedAt !== null) {
    return false;
  }
  if (consent.expiresAt !== null && consent.expiresAt.getTime() <= now.getTime()) {
    return false;
  }
  return true;
}

/** موافقت لغو شده است؟ */
export function isConsentRevoked(consent: DataShareConsent): boolean {
  return consent.revokedAt !== null;
}

/** موافقت در لحظه داده‌شده منقضی شده است؟ */
export function isConsentExpired(consent: DataShareConsent, now: Date = new Date()): boolean {
  return consent.expiresAt !== null && consent.expiresAt.getTime() <= now.getTime();
}

/**
 * صدور موافقت با اعتبارسنجی scope و انقضا.
 *
 * مالکیت داده در use case بررسی می‌شود (تنها جایی که سازمان فراخواننده معلوم
 * است)؛ این تابع فقط صحت خود entity را تضمین می‌کند.
 */
export function grantConsent(input: GrantConsentInput): DataShareConsent {
  if (!isValidConsentScope(input.scope)) {
    throw new ConsentExpiredError(`scope نامعتبر است: ${String(input.scope)}`);
  }
  const grantedAt = input.grantedAt ?? new Date();
  if (input.expiresAt !== undefined && input.expiresAt !== null) {
    if (input.expiresAt.getTime() <= grantedAt.getTime()) {
      throw new ConsentExpiredError('تاریخ انقضای موافقت باید بعد از زمان صدور باشد.');
    }
  }
  return {
    id: input.id,
    relationshipId: input.relationshipId,
    ownerOrganizationId: input.ownerOrganizationId,
    consumerOrganizationId: input.consumerOrganizationId,
    scope: input.scope,
    grantedAt,
    revokedAt: null,
    expiresAt: input.expiresAt ?? null,
  };
}

/**
 * لغو موافقت — فوری.
 *
 * فقط مالک داده مجاز است. نتیجه entity با revokedAt پرشده است که
 * hasActiveConsent را بلافاصله false می‌کند.
 */
export function revokeConsent(
  consent: DataShareConsent,
  organizationId: string,
  revokedAt: Date = new Date(),
): DataShareConsent {
  assertDataOwner(consent, organizationId);
  if (consent.revokedAt !== null) {
    throw new ConsentRevokedError(consent.id);
  }
  return { ...consent, revokedAt };
}

/** لغو با assert مالکیت، بدون نیاز به entity (برای use case). */
export function revokeConsentAsOwner(
  consent: DataShareConsent,
  ownerOrganizationId: string,
  revokedAt: Date = new Date(),
): DataShareConsent {
  if (consent.ownerOrganizationId !== ownerOrganizationId) {
    throw new NotDataOwnerError(ownerOrganizationId, consent.ownerOrganizationId);
  }
  return revokeConsent(consent, consent.ownerOrganizationId, revokedAt);
}

/** فهرست موافقت‌های فعال یک رابطه برای یک scope. */
export function activeConsentsForScope(
  consents: readonly DataShareConsent[],
  relationshipId: string,
  scope: ConsentScope,
  now: Date = new Date(),
): DataShareConsent[] {
  return consents.filter(
    (consent) =>
      consent.relationshipId === relationshipId && consent.scope === scope && hasActiveConsent(consent, now),
  );
}

/**
 * بررسی دسترسی: آیا سازمان مصرف‌کننده برای scope داده‌شده روی این رابطه
 * موافقت فعال دارد؟
 */
export function canAccessSharedData(
  consents: readonly DataShareConsent[],
  relationshipId: string,
  consumerOrganizationId: string,
  scope: ConsentScope,
  now: Date = new Date(),
): boolean {
  return consents.some(
    (consent) =>
      consent.relationshipId === relationshipId &&
      consent.consumerOrganizationId === consumerOrganizationId &&
      consent.scope === scope &&
      hasActiveConsent(consent, now),
  );
}