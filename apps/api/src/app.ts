import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';

import type { Env } from './env.js';
import type { JipDb } from '@jip/database';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerRequestContext } from './plugins/request-context.js';
import { registerTenantContext } from './plugins/tenant-context.js';
import { registerAuthGuard } from './plugins/auth-guard.js';
import { registerTracing } from './plugins/tracing.js';
import { registerSwagger } from './plugins/swagger.js';
import { registerRoutes } from './routes/index.js';
import { registerObservability } from './contexts/ops/observability.js';
import { InMemoryMetricsRegistry } from './contexts/ops/domain/metrics.js';

export interface BuildAppOptions {
  env: Env;
  /** اتصال Kysely اختیاری؛ در تست‌ها بدون آن repositoryهای in-memory استفاده می‌شوند. */
  db?: JipDb;
}

/**
 * ساخت Fastify instance و ثبت pluginها و routeها.
 * این تابع عمداً listen نمی‌کند تا در تست‌ها با fastify.inject قابل استفاده باشد.
 */
export async function buildApp(options: BuildAppOptions) {
  const { env } = options;
  const isProduction = env.NODE_ENV === 'production';

  const app = Fastify({
    logger: false,
    disableRequestLogging: false,
    trustProxy: true,
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
    genReqId: () => crypto.randomUUID(),
  });

  await app.register(cors, {
    origin: env.CORS_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(helmet, {
    ...(isProduction
      ? { hsts: { maxAge: 31536000, includeSubDomains: true, preload: true } }
      : { contentSecurityPolicy: false as const }),
  });

  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
  });

  await registerSwagger(app);

  registerErrorHandler(app);
  registerRequestContext(app);
  registerTenantContext(app);
  registerTracing(app);
  // احراز هویت: هر مسیر به‌جز allowlist عمومی نیازمند Bearer JWT معتبر است.
  registerAuthGuard(app, { jwtSecret: env.JWT_SECRET });

  registerObservability(app, {
    metricsRegistry: new InMemoryMetricsRegistry(),
    securityHeaders: true,
    rateLimit: { max: 120, windowMs: 60_000 },
    rateLimitPrefixes: ['/catalog/public', '/discovery/', '/ops/', '/auth/'],
  });

  registerRoutes(app, {
    otpSecret: env.OTP_SECRET,
    jwtSecret: env.JWT_SECRET,
    ...(env.PLATFORM_ADMIN_KEY !== undefined ? { platformAdminKey: env.PLATFORM_ADMIN_KEY } : {}),
    ...(options.db !== undefined ? { db: options.db } : {}),
  });

  return app;
}
