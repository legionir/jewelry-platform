/**
 * Identity context — use case «تمدید نشست با refresh token» (rotation).
 *
 * جریان:
 * 1. هش کردن refresh token دریافتی و یافتن نشست متناظر.
 * 2. بررسی اعتبار نشست (منقضی یا revoke نشده باشد) و تطبیق هش.
 * 3. rotation: revoke نشست قدیمی و صدور نشست/توکن جدید.
 * 4. صدور access token تازه.
 *
 * نکته امنیتی: استفاده مجدد از توکن قبلی پس از rotation شکست می‌خورد چون
 * نشست متناظر آن revoke شده است (تشخیص نشت توکن).
 */

import {
  generateRefreshToken,
  hashRefreshToken,
  isSessionActive,
  rotateSession,
} from '../domain/session.js';
import { issueAccessToken } from '../domain/jwt.js';
import { InvalidRefreshTokenError } from '../domain/errors.js';
import type {
  Clock,
  IdGenerator,
  SessionRepository,
  UserRepository,
} from './ports.js';

/** وابستگی‌های use case تمدید نشست. */
export interface RefreshSessionDeps {
  sessionRepository: SessionRepository;
  userRepository: UserRepository;
  clock: Clock;
  idGenerator: IdGenerator;
  jwtSecret: string;
  refreshTtlMs?: number;
  accessTtlMs?: number;
}

/** ورودی use case. */
export interface RefreshSessionInput {
  refreshToken: string;
}

/** خروجی use case. */
export interface RefreshSessionOutput {
  userId: string;
  accessToken: string;
  accessTokenExpiresAt: Date;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

/** اجرای use case تمدید نشست. */
export async function refreshSession(
  deps: RefreshSessionDeps,
  input: RefreshSessionInput,
): Promise<RefreshSessionOutput> {
  const now = deps.clock.now();
  const refreshTokenHash = hashRefreshToken(input.refreshToken);
  const existing = await deps.sessionRepository.findByRefreshHash(refreshTokenHash);

  if (existing === null || !isSessionActive(existing, now)) {
    throw new InvalidRefreshTokenError();
  }

  const nextRefreshToken = generateRefreshToken();
  const { revokedOld, next } = rotateSession({
    old: existing,
    newId: deps.idGenerator.generate(),
    newRefreshToken: nextRefreshToken,
    ...(deps.refreshTtlMs !== undefined ? { ttlMs: deps.refreshTtlMs } : {}),
    now,
  });

  await deps.sessionRepository.rotate({ revokedOld, next });

  const phone = await resolvePhone(deps.userRepository, existing.userId);
  const access = issueAccessToken({
    userId: existing.userId,
    phone,
    secret: deps.jwtSecret,
    ...(deps.accessTtlMs !== undefined ? { ttlMs: deps.accessTtlMs } : {}),
    now,
  });

  return {
    userId: existing.userId,
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken: nextRefreshToken,
    refreshTokenExpiresAt: next.expiresAt,
  };
}

/** یافتن شماره کاربر برای قرار دادن در access token. */
async function resolvePhone(
  userRepository: UserRepository,
  userId: string,
): Promise<string> {
  const user = await userRepository.findById(userId);
  return user?.phone ?? '';
}
