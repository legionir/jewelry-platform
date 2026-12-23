/**
 * @jip/api — Fastify plugin: auth guard (JWT access token).
 *
 * هر درخواست به‌جز مسیرهای عمومی allowlist باید هدر
 * `Authorization: Bearer <accessToken>` معتبر داشته باشد.
 *
 * - توکن با `verifyAccessToken` (HS256، همان secret صدور) بررسی می‌شود.
 * - در صورت نبود/نامعتبر بودن: 401 با بدنه استاندارد {error:{code,message}}.
 * - در صورت معتبر بودن: `request.user = { id: claims.sub, phone: claims.phone }`.
 *
 * مسیرهای عمومی به‌صورت allowlist تعریف شده‌اند؛ هر مسیر جدید پیش‌فرض
 * محافظت‌شده است تا فراموشی باعث باز شدن دسترسی نشود.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { verifyAccessToken } from '../contexts/identity/domain/jwt.js';

/** هویت کاربر احرازشده در طول request. */
export interface AuthenticatedUser {
  id: string;
  phone: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthenticatedUser | null;
  }
}

/** مسیرهایی که بدون توکن در دسترس‌اند (تطبیق دقیق). */
const PUBLIC_EXACT: readonly string[] = [
  '/healthz',
  '/readyz',
  '/ops/health',
  '/auth/otp/request',
  '/auth/otp/verify',
  '/auth/refresh',
  '/auth/logout',
];

/** پیشوندهای عمومی (کاتالوگ عمومی، مستندات، جست‌وجوی فروشنده). */
const PUBLIC_PREFIXES: readonly string[] = [
  '/catalog/public',
  '/docs',
  '/documentation',
  '/discovery/sellers',
];

function isPublicPath(url: string): boolean {
  // مسیر بدون query string مقایسه می‌شود.
  const path = url.split('?')[0] ?? url;
  if (PUBLIC_EXACT.includes(path)) {
    return true;
  }
  return PUBLIC_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix));
}

function unauthorized(message: string): { error: { code: string; message: string } } {
  return { error: { code: 'UNAUTHENTICATED', message } };
}

export interface AuthGuardOptions {
  jwtSecret: string;
}

/** ثبت hook احراز هویت روی نمونه Fastify. */
export function registerAuthGuard(app: FastifyInstance, options: AuthGuardOptions): void {
  app.addHook('preHandler', async (request: FastifyRequest, reply) => {
    request.user = null;

    // preflight CORS و مسیرهای عمومی بدون توکن.
    if (request.method === 'OPTIONS' || isPublicPath(request.url)) {
      return;
    }

    const header = request.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
      return reply.status(401).send(unauthorized('توکن دسترسی الزامی است.'));
    }

    const token = header.slice('Bearer '.length).trim();
    if (token.length === 0) {
      return reply.status(401).send(unauthorized('توکن دسترسی الزامی است.'));
    }

    const result = verifyAccessToken(token, options.jwtSecret);
    if (!result.ok) {
      const message =
        result.reason === 'expired'
          ? 'توکن دسترسی منقضی شده است.'
          : 'توکن دسترسی نامعتبر است.';
      return reply.status(401).send(unauthorized(message));
    }

    request.user = { id: result.claims.sub, phone: result.claims.phone };
  });
}

/**
 * شناسه کاربر جاری: اولویت با کاربر احرازشده از توکن، در نبود آن هدر
 * `x-user-id` (فقط برای تست‌های per-context که guard را سوار نمی‌کنند).
 */
export function currentUserId(request: {
  user?: AuthenticatedUser | null;
  headers: Record<string, unknown>;
}): string | null {
  if (request.user !== undefined && request.user !== null) {
    return request.user.id;
  }
  const raw = request.headers['x-user-id'];
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}
