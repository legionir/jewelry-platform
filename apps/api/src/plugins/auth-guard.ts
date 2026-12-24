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

import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { verifyAccessToken } from '../contexts/identity/domain/jwt.js';
import type { UserRepository } from '../contexts/identity/application/ports.js';

/** هویت کاربر احرازشده در طول request. */
export interface AuthenticatedUser {
  id: string;
  phone: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthenticatedUser | null;
    /** فقط وقتی true است که x-platform-key معتبر ارائه شده باشد (مسیرهای /admin). */
    platformAdmin: boolean;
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

/**
 * مسیرهای ادمین پلتفرم: احراز هویت آن‌ها با کلید `x-platform-key` در خود
 * route انجام می‌شود (fail-closed)، پس اینجا توکن JWT الزامی نیست.
 */
const PLATFORM_KEY_PREFIXES: readonly string[] = ['/admin'];

function isPlatformKeyPath(url: string): boolean {
  const path = url.split('?')[0] ?? url;
  return PLATFORM_KEY_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + '/'));
}

export function isPublicPath(url: string): boolean {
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
  userRepository?: UserRepository;
  /** کلید ادمین پلتفرم؛ فقط برای اعتبارسنجی مسیرهای /admin با x-platform-key. */
  platformKey?: string;
  /** secret قبلی JWT در پنجرهٔ چرخش (اختیاری). */
  previousJwtSecret?: string;
}

/** ثبت hook احراز هویت روی نمونه Fastify. */
export function registerAuthGuard(app: FastifyInstance, options: AuthGuardOptions): void {
  app.addHook('preHandler', async (request: FastifyRequest, reply) => {
    request.user = null;
    request.platformAdmin = false;

    // preflight CORS و مسیرهای عمومی بدون توکن.
    if (request.method === 'OPTIONS' || isPublicPath(request.url)) {
      return;
    }
    // مسیرهای /admin فقط با کلید معتبر پلتفرم از JWT مستثنا می‌شوند؛ در غیر این صورت
    // جریان عادی JWT/عضویت ادامه می‌یابد (تیکت‌های پشتیبانی متعلق به سازمان با JWT).
    if (isPlatformKeyPath(request.url)) {
      const provided = request.headers['x-platform-key'];
      const expected = options.platformKey;
      if (
        typeof provided === 'string' &&
        expected !== undefined &&
        expected.length > 0 &&
        provided.length === expected.length &&
        timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'))
      ) {
        request.platformAdmin = true;
        return;
      }
    }

    const header = request.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
      return reply.status(401).send(unauthorized('توکن دسترسی الزامی است.'));
    }

    const token = header.slice('Bearer '.length).trim();
    if (token.length === 0) {
      return reply.status(401).send(unauthorized('توکن دسترسی الزامی است.'));
    }

    const result = verifyAccessToken(
      token,
      options.jwtSecret,
      new Date(),
      options.previousJwtSecret,
    );
    if (!result.ok) {
      const message =
        result.reason === 'expired'
          ? 'توکن دسترسی منقضی شده است.'
          : 'توکن دسترسی نامعتبر است.';
      return reply.status(401).send(unauthorized(message));
    }

    if (options.userRepository !== undefined) {
      const user = await options.userRepository.findById(result.claims.sub);
      if (user === null || user.status !== 'active') {
        return reply.status(401).send(unauthorized('حساب فعال نیست.'));
      }
    }
    request.user = { id: result.claims.sub, phone: result.claims.phone };
  });
}

/**
 * شناسه کاربر جاری: اگر auth-guard سوار باشد (`request.user` تعریف شده)، فقط
 * توکن معتبر منبع هویت است و هدر `x-user-id` نادیده گرفته می‌شود (جلوگیری از
 * جعل هویت). تنها وقتی guard سوار نیست (تست‌های per-context) هدر fallback است.
 */
export function currentUserId(request: {
  user?: AuthenticatedUser | null;
  headers: Record<string, unknown>;
}): string | null {
  if (request.user !== undefined) {
    return request.user !== null ? request.user.id : null;
  }
  const raw = request.headers['x-user-id'];
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}
