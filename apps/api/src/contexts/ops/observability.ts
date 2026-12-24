/**
 * Ops context — هوک observability سراسری.
 *
 * این پلاگین request id، structured log per request و متریک‌های per-request
 * را ثبت می‌کند و هدرهای امنیتی (helmet-like) را ست می‌کند.
 */

import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { MetricsRegistry } from './domain/metrics.js';
import { InMemoryRateLimiter, type RateLimiter } from './application/rate-limit.js';

/** گزینه‌های پلاگین observability. */
export interface ObservabilityOptions {
  readonly metricsRegistry: MetricsRegistry;
  /** تابع ثبت لاگ ساختاریافته (اختیاری؛ پیش‌فرض console JSON). */
  readonly log?: (entry: Record<string, unknown>) => void;
  /** فعال/غیرفعال کردن متریک‌های per-request. */
  readonly metrics?: boolean;
  /** فعال/غیرفعال کردن هدرهای امنیتی. */
  readonly securityHeaders?: boolean;
  /** rate limit per-IP روی routeهای عمومی (اختیاری). */
  readonly rateLimit?: { max: number; windowMs: number };
  /** محدودکنندهٔ تزریقی (مثلاً Redis مشترک)؛ در نبود آن in-memory. */
  readonly rateLimiter?: RateLimiter;
  /** پیشوند مسیرهای عمومی که rate limit روی آن‌ها اعمال می‌شود. */
  readonly rateLimitPrefixes?: readonly string[];
}

/** ثبت پلاگین observability روی app. */
export function registerObservability(app: FastifyInstance, options: ObservabilityOptions): void {
  // ---- request id -----------------------------------------------------------

  app.addHook('onRequest', async (request, reply) => {
    const existing = request.headers['x-request-id'];
    const requestId = typeof existing === 'string' && existing.length > 0 ? existing : randomUUID();
    request.id = requestId;
    reply.header('x-request-id', requestId);
  });

  // ---- structured log + metrics --------------------------------------------

  app.addHook('onResponse', async (request, reply) => {
    const durationMs = Math.round(reply.elapsedTime * 100) / 100;
    options.log?.({
      level: 'info',
      message: `${request.method} ${request.url} ${reply.statusCode}`,
      timestamp: new Date().toISOString(),
      request_id: request.id,
      organization_id: request.headers['x-organization-id'] ?? null,
      context: {
        method: request.method,
        url: request.url,
        status_code: reply.statusCode,
        duration_ms: durationMs,
      },
    });

    if (options.metrics !== false) {
      const registry = options.metricsRegistry;
      const route = request.routeOptions?.url ?? request.url;
      registry.increment('http_requests_total', {
        method: request.method,
        route,
        status: String(reply.statusCode),
      });
      registry.observeDuration('http_request_duration_ms', durationMs, {
        method: request.method,
        route,
      });
    }
  });

  // ---- rate limit per-IP روی routeهای عمومی ---------------------------------

  if (options.rateLimit) {
    const limiter: RateLimiter = options.rateLimiter ?? new InMemoryRateLimiter(options.rateLimit);
    const prefixes = options.rateLimitPrefixes ?? ['/catalog/public', '/ops/'];
    app.addHook('onRequest', async (request, reply) => {
      const url = request.url.split('?')[0] ?? request.url;
      const applies = prefixes.some((p) => url.startsWith(p));
      if (!applies) return;
      const ip =
        (request.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ??
        request.ip;
      const result = await limiter.check(ip);
      reply.header('x-ratelimit-limit', String(result.limit));
      reply.header('x-ratelimit-remaining', String(result.remaining));
      reply.header('x-ratelimit-reset', result.resetAt);
      if (!result.allowed) {
        reply.header('retry-after', '60');
        await reply.status(429).send({
          error: { code: 'RATE_LIMITED', message: 'تعداد درخواست‌ها بیش از حد مجاز است.' },
        });
      }
    });
  }

  // ---- security headers (helmet-like) ---------------------------------------

  if (options.securityHeaders !== false) {
    app.addHook('onSend', async (_request, reply) => {
      reply.header('x-content-type-options', 'nosniff');
      reply.header('x-frame-options', 'DENY');
      reply.header('x-xss-protection', '0');
      reply.header('referrer-policy', 'no-referrer');
      reply.header(
        'content-security-policy',
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      );
      reply.header('cross-origin-opener-policy', 'same-origin');
      reply.header('cross-origin-resource-policy', 'same-origin');
      reply.header('origin-agent-cluster', '?1');
      reply.removeHeader('x-powered-by');
    });
  }
}
