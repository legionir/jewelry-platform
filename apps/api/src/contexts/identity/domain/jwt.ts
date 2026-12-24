/**
 * Identity context — صدور و اعتبارسنجی access token (JWT با HMAC-SHA256).
 *
 * چرا پیاده‌سازی دستی؟
 * - وابستگی خارجی اضافه نمی‌خواهیم و الگوریتم HS256 ساده و مشخص است.
 * - فقط همین یک الگوریتم پذیرفته می‌شود (جلوگیری از حمله alg=none / algorithm confusion).
 *
 * access token کوتاه‌مدت است (پیش‌فرض ۱۵ دقیقه) و claims حداقلی دارد.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

/** الگوریتم مجاز امضا. */
const ALGORITHM = 'HS256';

/** مدت اعتبار access token (پیش‌فرض ۱۵ دقیقه). */
export const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;

/** claims داخل access token. */
export interface AccessTokenClaims {
  /** شناسه کاربر. */
  sub: string;
  /** شماره موبایل. */
  phone: string;
  /** زمان صدور (ثانیه از epoch). */
  iat: number;
  /** زمان انقضا (ثانیه از epoch). */
  exp: number;
  /** صادرکننده. */
  iss: string;
}

/** رمزگذاری base64url بدون padding. */
function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

/** امضای HMAC-SHA256 روی داده ورودی. */
function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data, 'utf8').digest('base64url');
}

/** صدور access token امضاشده. */
export function issueAccessToken(input: {
  userId: string;
  phone: string;
  secret: string;
  ttlMs?: number;
  now?: Date;
  issuer?: string;
}): { token: string; expiresAt: Date } {
  const now = input.now ?? new Date();
  const ttlMs = input.ttlMs ?? ACCESS_TOKEN_TTL_MS;
  const iat = Math.floor(now.getTime() / 1000);
  const exp = Math.floor((now.getTime() + ttlMs) / 1000);

  const header = { alg: ALGORITHM, typ: 'JWT' };
  const payload: AccessTokenClaims = {
    sub: input.userId,
    phone: input.phone,
    iat,
    exp,
    iss: input.issuer ?? 'jip-api',
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = sign(signingInput, input.secret);

  return {
    token: `${signingInput}.${signature}`,
    expiresAt: new Date(exp * 1000),
  };
}

/** مقایسهٔ timing-safe امضای HMAC؛ طول نامساوی همیشه ناموفق است. */
function signatureMatches(signingInput: string, signature: string, secret: string): boolean {
  const expected = sign(signingInput, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** نتیجه اعتبارسنجی access token. */
export type VerifyAccessTokenResult =
  | { ok: true; claims: AccessTokenClaims }
  | { ok: false; reason: 'malformed' | 'bad_signature' | 'expired' | 'bad_algorithm' };

/**
 * اعتبارسنجی access token: ساختار، الگوریتم، امضا و انقضا.
 * هیچ وابستگی خارجی ندارد و فقط HS256 را می‌پذیرد.
 */
export function verifyAccessToken(
  token: string,
  secret: string,
  now: Date = new Date(),
  previousSecret?: string,
): VerifyAccessTokenResult {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, reason: 'malformed' };
  }
  const [encodedHeader, encodedPayload, signature] = parts;

  let header: { alg?: string; typ?: string };
  try {
    header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (header.alg !== ALGORITHM) {
    return { ok: false, reason: 'bad_algorithm' };
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  if (!signatureMatches(signingInput, signature, secret)) {
    // پنجرهٔ چرخش: توکن‌های صادرشده با secret قبلی تا انقضای کوتاه‌مدت پذیرفته می‌شوند.
    if (previousSecret === undefined || !signatureMatches(signingInput, signature, previousSecret)) {
      return { ok: false, reason: 'bad_signature' };
    }
  }

  let claims: AccessTokenClaims;
  try {
    claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'malformed' };
  }

  const nowSeconds = Math.floor(now.getTime() / 1000);
  if (typeof claims.exp !== 'number' || nowSeconds >= claims.exp) {
    return { ok: false, reason: 'expired' };
  }

  return { ok: true, claims };
}
