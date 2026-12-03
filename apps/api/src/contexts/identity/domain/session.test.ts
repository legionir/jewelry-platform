/**
 * تست‌های entity نشست و منطق refresh token (بدون پایگاه‌داده).
 */

import { describe, expect, it } from 'vitest';
import {
  createSession,
  generateRefreshToken,
  hashRefreshToken,
  isSessionActive,
  revokeSession,
  rotateSession,
} from './session.js';

const NOW = new Date('2024-06-01T10:00:00Z');

describe('refresh token', () => {
  it('توکن‌ها تصادفی و یکتا هستند', () => {
    const a = generateRefreshToken();
    const b = generateRefreshToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThan(20);
  });

  it('هش پایدار است و توکن خام را افشا نمی‌کند', () => {
    const token = generateRefreshToken();
    const hash = hashRefreshToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
    expect(hashRefreshToken(token)).toBe(hash);
  });
});

describe('createSession', () => {
  it('فقط هش توکن را ذخیره می‌کند', () => {
    const token = generateRefreshToken();
    const session = createSession({
      id: 's1',
      userId: 'u1',
      refreshToken: token,
      createdAt: NOW,
    });
    expect(session.refreshTokenHash).toBe(hashRefreshToken(token));
    expect(JSON.stringify(session)).not.toContain(token);
    expect(session.revokedAt).toBeNull();
    expect(session.expiresAt.getTime()).toBe(NOW.getTime() + 30 * 24 * 60 * 60 * 1000);
  });
});

describe('isSessionActive', () => {
  it('نشست فعال، منقضی و revoke را تشخیص می‌دهد', () => {
    const active = createSession({ id: 's', userId: 'u', refreshToken: 't', createdAt: NOW });
    expect(isSessionActive(active, NOW)).toBe(true);

    const expired = createSession({
      id: 's',
      userId: 'u',
      refreshToken: 't',
      createdAt: NOW,
      ttlMs: 1000,
    });
    expect(isSessionActive(expired, new Date(NOW.getTime() + 2000))).toBe(false);

    const revoked = revokeSession(active, NOW);
    expect(isSessionActive(revoked, NOW)).toBe(false);
  });
});

describe('rotateSession', () => {
  it('نشست قدیمی revoke و نشست جدید با توکن تازه صادر می‌شود', () => {
    const oldToken = generateRefreshToken();
    const old = createSession({
      id: 's1',
      userId: 'u1',
      refreshToken: oldToken,
      createdAt: NOW,
    });
    const newToken = generateRefreshToken();

    const { revokedOld, next } = rotateSession({
      old,
      newId: 's2',
      newRefreshToken: newToken,
      now: NOW,
    });

    expect(revokedOld.id).toBe('s1');
    expect(revokedOld.revokedAt).toEqual(NOW);
    expect(next.id).toBe('s2');
    expect(next.refreshTokenHash).toBe(hashRefreshToken(newToken));
    expect(next.refreshTokenHash).not.toBe(old.refreshTokenHash);
    expect(next.revokedAt).toBeNull();
    expect(isSessionActive(revokedOld, NOW)).toBe(false);
    expect(isSessionActive(next, NOW)).toBe(true);
  });
});

describe('revokeSession', () => {
  it('idempotent است', () => {
    const session = createSession({ id: 's', userId: 'u', refreshToken: 't', createdAt: NOW });
    const once = revokeSession(session, NOW);
    const twice = revokeSession(once, new Date(NOW.getTime() + 1000));
    expect(twice.revokedAt).toEqual(NOW);
  });
});
