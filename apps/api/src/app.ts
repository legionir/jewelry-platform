import Fastify, { type FastifyBaseLogger } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';

import type { Env } from './env.js';
import type { JipDb } from '@jip/database';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerRequestContext } from './plugins/request-context.js';
import { registerTenantContext } from './plugins/tenant-context.js';
import { registerAuthGuard } from './plugins/auth-guard.js';
import { registerAccessControl } from './plugins/access-control.js';
import { registerIdempotency } from './plugins/idempotency.js';
import { registerSubscriptionGate } from './plugins/subscription-gate.js';
import { InMemorySubscriptionRepository, KyselySubscriptionRepository } from './contexts/billing/infrastructure/index.js';
import { systemClock } from './contexts/billing/application/ports.js';
import type { MembershipRepository } from './contexts/memberships/application/ports.js';
import { InMemoryMembershipRepository } from './contexts/memberships/infrastructure/in-memory.repositories.js';
import { createKyselyMembershipRepository } from './contexts/memberships/infrastructure/kysely.repositories.js';
import { createKyselyUserRepository } from './contexts/identity/infrastructure/user.repository.js';
import { InMemoryUserRepository } from './contexts/identity/infrastructure/in-memory.repositories.js';
import { registerTracing } from './plugins/tracing.js';
import { registerSwagger } from './plugins/swagger.js';
import { registerRoutes } from './routes/index.js';
import { registerObservability } from './contexts/ops/observability.js';
import { InMemoryMetricsRegistry } from './contexts/ops/domain/metrics.js';
import { RedisRateLimiter } from './contexts/ops/application/rate-limit.js';
import { RedisIdempotencyStore } from './contexts/ops/application/redis-idempotency-store.js';
import { RedisConnection } from './infrastructure/redis-client.js';
import type { PaymentGateway } from './contexts/billing/application/ports.js';

export interface BuildAppOptions {
  env: Env;
  /** اتصال Kysely اختیاری؛ در تست‌ها بدون آن repositoryهای in-memory استفاده می‌شوند. */
  db?: JipDb;
  /** نمونهٔ لاگر (pino) ساخته‌شده در main؛ در تست‌ها خاموش می‌ماند. */
  logger?: FastifyBaseLogger;
  /** مخزن عضویت تزریقی (برای تست‌های یکپارچهٔ RBAC)؛ در نبود آن از db یا in-memory ساخته می‌شود. */
  membershipRepository?: MembershipRepository;
  /** درگاه پرداخت تزریقی برای تست؛ در production از پیکربندی محیط ساخته می‌شود. */
  paymentGateway?: PaymentGateway;
}

/**
 * ساخت Fastify instance و ثبت pluginها و routeها.
 * این تابع عمداً listen نمی‌کند تا در تست‌ها با fastify.inject قابل استفاده باشد.
 */
export async function buildApp(options: BuildAppOptions) {
  const { env } = options;
  const isProduction = env.NODE_ENV === 'production';

  const app = Fastify({
    ...(options.logger !== undefined
      ? { loggerInstance: options.logger }
      : { logger: false }),
    disableRequestLogging: false,
    // فقط پشت پروکسی معتبر (env.TRUST_PROXY=true) به X-Forwarded-For اعتماد می‌کنیم.
    trustProxy: env.TRUST_PROXY === 'true',
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
    genReqId: () => crypto.randomUUID(),
    // سقف اندازهٔ بدنه (پیش‌فرض ۱ مگابایت)؛ بدنهٔ بزرگ‌تر پیش از رسیدن به handler → ۴۱۳.
    bodyLimit: env.BODY_LIMIT_BYTES ?? 1_048_576,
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
    max: env.RATE_LIMIT_MAX ?? 300,
    timeWindow: '1 minute',
  });

  const swaggerEnabled = env.SWAGGER_ENABLED ?? !isProduction;
  if (swaggerEnabled) {
    await registerSwagger(app);
  }

  registerErrorHandler(app);
  registerRequestContext(app);
  registerTenantContext(app);
  registerTracing(app);
  // احراز هویت: هر مسیر به‌جز allowlist عمومی نیازمند Bearer JWT معتبر است.
  const userRepository = options.db !== undefined
    ? createKyselyUserRepository(options.db)
    : new InMemoryUserRepository();
  registerAuthGuard(app, {
    jwtSecret: env.JWT_SECRET,
    userRepository,
    ...(env.PLATFORM_ADMIN_KEY !== undefined ? { platformKey: env.PLATFORM_ADMIN_KEY } : {}),
    ...(env.JWT_PREVIOUS_SECRET !== undefined ? { previousJwtSecret: env.JWT_PREVIOUS_SECRET } : {}),
  });

  // کنترل دسترسی: عضویت فعال در سازمان + مجوز نقش (RBAC) برای هر مسیر سازمانی.
  const membershipRepository: MembershipRepository =
    options.membershipRepository ??
    (options.db !== undefined
      ? createKyselyMembershipRepository(options.db)
      : new InMemoryMembershipRepository());
  registerAccessControl(app, { membershipRepository });
  // اتصال Redis مشترک برای storeهای چندنمونه‌ای (rate limit و/یا idempotency).
  let sharedRedis: RedisConnection | undefined;
  if (env.RATE_LIMIT_BACKEND === 'redis' || env.IDEMPOTENCY_BACKEND === 'redis') {
    sharedRedis = await RedisConnection.connect(env.REDIS_URL);
    const redisToClose = sharedRedis;
    app.addHook('onClose', async () => redisToClose.close());
  }

  // idempotency اختیاری روی هدر Idempotency-Key برای درخواست‌های نوشتن.
  registerIdempotency(app, {
    ...(sharedRedis !== undefined && env.IDEMPOTENCY_BACKEND === 'redis'
      ? { store: new RedisIdempotencyStore(sharedRedis, 600) }
      : {}),
  });

  // دروازه اشتراک: عملیات نوشتن سازمانی بدون اشتراک معتبر مسدود می‌شود.
  // پیش‌فرض در production روشن و در تست/توسعه خاموش است (با SUBSCRIPTION_GATE قابل تغییر).
  const subscriptionGateEnabled = env.SUBSCRIPTION_GATE ?? isProduction;
  registerSubscriptionGate(app, {
    subscriptionRepository:
      options.db !== undefined
        ? new KyselySubscriptionRepository(options.db)
        : new InMemorySubscriptionRepository(),
    clock: systemClock,
    enabled: subscriptionGateEnabled,
  });

  const rateLimitConfig = { max: env.RATE_LIMIT_MAX ?? 120, windowMs: 60_000 };
  const rateLimiter =
    sharedRedis !== undefined && env.RATE_LIMIT_BACKEND === 'redis'
      ? new RedisRateLimiter(sharedRedis, rateLimitConfig)
      : undefined;

  registerObservability(app, {
    metricsRegistry: new InMemoryMetricsRegistry(),
    securityHeaders: true,
    rateLimit: rateLimitConfig,
    ...(rateLimiter !== undefined ? { rateLimiter } : {}),
    rateLimitPrefixes: ['/catalog/public', '/discovery/', '/ops/', '/auth/'],
  });

  registerRoutes(app, {
    otpSecret: env.OTP_SECRET,
    jwtSecret: env.JWT_SECRET,
    ...(env.PLATFORM_ADMIN_KEY !== undefined ? { platformAdminKey: env.PLATFORM_ADMIN_KEY } : {}),
    ...(env.DOCUMENT_SIGNING_SECRET !== undefined
      ? { documentSigningSecret: env.DOCUMENT_SIGNING_SECRET }
      : {}),
    ...(options.db !== undefined ? { db: options.db } : {}),
    userRepository,
    membershipRepository,
    ...(options.paymentGateway !== undefined ? { paymentGateway: options.paymentGateway } : {}),
  });

  return app;
}
