/**
 * Memberships context — entity دعوت (invitation).
 *
 * امنیت:
 * - توکن دعوت یک رشته‌ی تصادفی امن (32 بایت، base64url) است و فقط «هش SHA-256»
 *   آن در پایگاه‌داده ذخیره می‌شود؛ توکن خام فقط یک‌بار در لینک دعوت برمی‌گردد.
 * - دعوت تاریخ انقضا دارد و پس از accept/revoke دیگر قابل استفاده نیست.
 */

import { createHash, randomBytes } from 'node:crypto';
import { MembershipRole } from './membership.js';

/** مدت اعتبار پیش‌فرض دعوت (۷ روز). */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** تعداد بایت تصادفی توکن دعوت. */
const INVITATION_TOKEN_BYTES = 32;

/** entity دعوت. */
export interface Invitation {
  readonly id: string;
  readonly organizationId: string;
  readonly phone: string;
  readonly role: MembershipRole;
  /** هش توکن؛ توکن خام هرگز ذخیره نمی‌شود. */
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly acceptedAt: Date | null;
  readonly revokedAt: Date | null;
  readonly createdBy: string | null;
  readonly createdAt: Date;
}

/** تولید توکن خام دعوت (فقط یک‌بار به کاربر داده می‌شود). */
export function generateInvitationToken(): string {
  return randomBytes(INVITATION_TOKEN_BYTES).toString('base64url');
}

/** هش SHA-256 توکن دعوت برای ذخیره‌سازی امن. */
export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** داده لازم برای ساخت دعوت جدید. */
export interface CreateInvitationInput {
  id: string;
  organizationId: string;
  phone: string;
  role: MembershipRole;
  /** توکن خام؛ داخل تابع هش می‌شود. */
  token: string;
  createdBy?: string | null;
  ttlMs?: number;
  createdAt?: Date;
}

/** ساخت دعوت جدید از روی توکن خام. */
export function createInvitation(input: CreateInvitationInput): Invitation {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId: input.organizationId,
    phone: input.phone,
    role: input.role,
    tokenHash: hashInvitationToken(input.token),
    expiresAt: new Date(now.getTime() + (input.ttlMs ?? INVITATION_TTL_MS)),
    acceptedAt: null,
    revokedAt: null,
    createdBy: input.createdBy ?? null,
    createdAt: now,
  };
}

/** آیا دعوت منقضی شده است؟ */
export function isInvitationExpired(
  invitation: Pick<Invitation, 'expiresAt'>,
  now: Date = new Date(),
): boolean {
  return now.getTime() >= invitation.expiresAt.getTime();
}

/** آیا دعوت هنوز قابل استفاده است؟ (پذیرفته یا باطل نشده و منقضی نشده) */
export function isInvitationPending(
  invitation: Pick<Invitation, 'acceptedAt' | 'revokedAt' | 'expiresAt'>,
  now: Date = new Date(),
): boolean {
  if (invitation.acceptedAt !== null || invitation.revokedAt !== null) {
    return false;
  }
  return !isInvitationExpired(invitation, now);
}

/** پذیرفتن دعوت (idempotent روی acceptedAt). */
export function acceptInvitation(
  invitation: Invitation,
  now: Date = new Date(),
): Invitation {
  if (invitation.acceptedAt !== null) {
    return invitation;
  }
  return { ...invitation, acceptedAt: now };
}

/** باطل کردن دعوت (idempotent). */
export function revokeInvitation(
  invitation: Invitation,
  now: Date = new Date(),
): Invitation {
  if (invitation.revokedAt !== null) {
    return invitation;
  }
  return { ...invitation, revokedAt: now };
}
