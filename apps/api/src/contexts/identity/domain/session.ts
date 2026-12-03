/**
 * Identity context — entity نشست (session) و منطق refresh token.
 *
 * امنیت:
 * - refresh token یک رشته تصادفی امن (32 بایت، base64url) است و فقط هش SHA-256
 *   آن در پایگاه‌داده ذخیره می‌شود.
 * - rotation: با هر refresh، نشست قدیمی revoke و یک نشست جدید با توکن تازه
 *   صادر می‌شود (detect reuse: توکن قبلی دیگر معتبر نیست).
 * - revoke: نشست جاری یا همه نشست‌های کاربر باطل می‌شوند.
 */

import { createHash, randomBytes } from 'node:crypto';

/** مدت اعتبار refresh token (پیش‌فرض ۳۰ روز). */
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** تعداد بایت تصادفی refresh token. */
const REFRESH_TOKEN_BYTES = 32;

/** entity نشست. */
export interface Session {
  readonly id: string;
  readonly userId: string;
  /** هش refresh token؛ توکن خام هرگز ذخیره نمی‌شود. */
  readonly refreshTokenHash: string;
  readonly userAgent: string | null;
  readonly ip: string | null;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly createdAt: Date;
}

/** تولید refresh token خام (فقط یک‌بار به کلاینت داده می‌شود). */
export function generateRefreshToken(): string {
  return randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
}

/** هش SHA-256 یک refresh token برای ذخیره‌سازی امن. */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** داده لازم برای ساخت نشست جدید. */
export interface CreateSessionInput {
  id: string;
  userId: string;
  /** توکن خام refresh؛ داخل تابع هش می‌شود. */
  refreshToken: string;
  userAgent?: string | null;
  ip?: string | null;
  ttlMs?: number;
  createdAt?: Date;
}

/** ساخت نشست جدید از روی توکن خام refresh. */
export function createSession(input: CreateSessionInput): Session {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    userId: input.userId,
    refreshTokenHash: hashRefreshToken(input.refreshToken),
    userAgent: input.userAgent ?? null,
    ip: input.ip ?? null,
    expiresAt: new Date(now.getTime() + (input.ttlMs ?? REFRESH_TTL_MS)),
    revokedAt: null,
    createdAt: now,
  };
}

/** آیا نشست معتبر است؟ (منقضی یا revoke نشده باشد) */
export function isSessionActive(
  session: Pick<Session, 'expiresAt' | 'revokedAt'>,
  now: Date = new Date(),
): boolean {
  if (session.revokedAt !== null) {
    return false;
  }
  return now.getTime() < session.expiresAt.getTime();
}

/**
 * rotation نشست: نشست قدیمی revoke و مشخصات نشست جدید برگردانده می‌شود.
 * این تابع side-effect ندارد؛ تصمیم درباره ذخیره با repository است.
 */
export function rotateSession(input: {
  old: Session;
  newId: string;
  newRefreshToken: string;
  ttlMs?: number;
  now?: Date;
}): { revokedOld: Session; next: Session } {
  const now = input.now ?? new Date();
  const revokedOld: Session = { ...input.old, revokedAt: now };
  const next = createSession({
    id: input.newId,
    userId: input.old.userId,
    refreshToken: input.newRefreshToken,
    userAgent: input.old.userAgent,
    ip: input.old.ip,
    ...(input.ttlMs !== undefined ? { ttlMs: input.ttlMs } : {}),
    createdAt: now,
  });
  return { revokedOld, next };
}

/** revoke نشست (idempotent: اگر قبلاً revoke شده، همان می‌ماند). */
export function revokeSession(
  session: Session,
  now: Date = new Date(),
): Session {
  if (session.revokedAt !== null) {
    return session;
  }
  return { ...session, revokedAt: now };
}
