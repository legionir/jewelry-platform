import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';

import type { Env } from './env.js';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerRequestContext } from './plugins/request-context.js';
import { registerTracing } from './plugins/tracing.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerRoutes } from './routes/index.js';

export interface BuildAppOptions {
  env: Env;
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

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Jewelry Industry Platform API',
        description: 'سرویس API پلتفرم صنعت طلا و جواهر',
        version: '0.1.0',
      },
      servers: [{ url: `http://localhost:${env.PORT}` }],
      tags: [{ name: 'health', description: 'سلامت سرویس' }],
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
  });

  registerErrorHandler(app);
  registerRequestContext(app);
  registerTracing(app);

  registerHealthRoutes(app);
  registerRoutes(app);

  return app;
}
