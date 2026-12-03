/**
 * Identity context — use caseهای «خروج».
 *
 * - logout: باطل کردن نشست جاری (بر اساس refresh token دریافتی).
 * - logoutAll: باطل کردن همه نشست‌های کاربر (مثلاً پس از تغییر شماره یا مشکوک شدن به نشت).
 */

import { hashRefreshToken } from '../domain/session.js';
import type { Clock, SessionRepository } from './ports.js';

/** وابستگی‌های use case خروج. */
export interface LogoutDeps {
  sessionRepository: SessionRepository;
  clock: Clock;
}

/** ورودی خروج از نشست جاری. */
export interface LogoutInput {
  refreshToken: string;
}

/** خروج از نشست جاری (idempotent). */
export async function logout(
  deps: LogoutDeps,
  input: LogoutInput,
): Promise<{ revoked: boolean }> {
  const refreshTokenHash = hashRefreshToken(input.refreshToken);
  const session = await deps.sessionRepository.findByRefreshHash(refreshTokenHash);

  if (session === null) {
    // برای جلوگیری از افشای اطلاعات، خروج همیشه موفق اعلام می‌شود.
    return { revoked: false };
  }

  await deps.sessionRepository.revoke(session.id, deps.clock.now());
  return { revoked: true };
}

/** وابستگی‌های use case خروج از همه نشست‌ها. */
export interface LogoutAllDeps {
  sessionRepository: SessionRepository;
  clock: Clock;
}

/** خروج از همه نشست‌های کاربر. */
export async function logoutAll(
  deps: LogoutAllDeps,
  input: { userId: string },
): Promise<{ revokedCount: number }> {
  const revokedCount = await deps.sessionRepository.revokeAllForUser(
    input.userId,
    deps.clock.now(),
  );
  return { revokedCount };
}
