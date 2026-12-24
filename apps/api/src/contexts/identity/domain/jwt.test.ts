/**
 * تست‌های access token (JWT HS256 دستی).
 */

import { describe, expect, it } from 'vitest';
import {
  ACCESS_TOKEN_TTL_MS,
  issueAccessToken,
  verifyAccessToken,
} from './jwt.js';

const SECRET = 'test-jwt-secret-that-is-long-enough!!';
const NOW = new Date('2024-06-01T10:00:00Z');

describe('issueAccessToken / verifyAccessToken', () => {
  it('توکن معتبر صادر و پذیرفته می‌شود', () => {
    const { token, expiresAt } = issueAccessToken({
      userId: 'u1',
      phone: '09121234567',
      secret: SECRET,
      now: NOW,
    });

    expect(token.split('.').length).toBe(3);
    expect(expiresAt.getTime()).toBe(NOW.getTime() + ACCESS_TOKEN_TTL_MS);

    const result = verifyAccessToken(token, SECRET, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.claims.sub).toBe('u1');
      expect(result.claims.phone).toBe('09121234567');
    }
  });

  it('امضای غلط رد می‌شود', () => {
    const { token } = issueAccessToken({
      userId: 'u1',
      phone: '09121234567',
      secret: SECRET,
      now: NOW,
    });
    const result = verifyAccessToken(token, 'another-secret-32-chars-long!!!!', NOW);
    expect(result).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('توکن منقضی رد می‌شود', () => {
    const { token } = issueAccessToken({
      userId: 'u1',
      phone: '09121234567',
      secret: SECRET,
      now: NOW,
      ttlMs: 1000,
    });
    const later = new Date(NOW.getTime() + 5000);
    expect(verifyAccessToken(token, SECRET, later)).toEqual({
      ok: false,
      reason: 'expired',
    });
  });

  it('الگوریتم غیر HS256 رد می‌شود (alg confusion)', () => {
    const forged = ['eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0', 'eyJzdWIiOiJ1MSJ9', ''].join('.');
    expect(verifyAccessToken(forged, SECRET, NOW)).toEqual({
      ok: false,
      reason: 'bad_algorithm',
    });
  });

  it('توکن بدشکل رد می‌شود', () => {
    expect(verifyAccessToken('not-a-jwt', SECRET, NOW)).toEqual({
      ok: false,
      reason: 'malformed',
    });
  });

  it('پنجرهٔ چرخش: توکن کلید قبلی فقط با previousSecret پذیرفته می‌شود و پس از حذف آن رد می‌شود', () => {
    const newer = 'new-jwt-secret-that-is-long-enough-0001';
    const older = 'old-jwt-secret-that-is-long-enough-0002';
    const { token: oldToken } = issueAccessToken({ userId: 'u2', phone: '09120000000', secret: older, now: NOW });
    const { token: newToken } = issueAccessToken({ userId: 'u3', phone: '09120000001', secret: newer, now: NOW });
    expect(verifyAccessToken(oldToken, newer, NOW).ok).toBe(false);
    expect(verifyAccessToken(oldToken, newer, NOW, older).ok).toBe(true);
    expect(verifyAccessToken(newToken, newer, NOW, older).ok).toBe(true);
    // پایان پنجره: previous حذف می‌شود و توکن قدیمی دیگر پذیرفته نیست.
    expect(verifyAccessToken(oldToken, newer, NOW).ok).toBe(false);
  });
});
