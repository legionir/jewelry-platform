/*
 * پیکربندی @fastify/swagger و @fastify/swagger-ui.
 * OpenAPI 3.0 — Jewelry Industry Platform API نسخه 1.0.0.
 * Scheme امنیتی Bearer JWT به عنوان placeholder برای P3.10 (فعلاً اختیاری).
 */
import type { FastifyInstance } from 'fastify';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';

/** ثبت افزونه‌های مستندات OpenAPI روی نمونه Fastify. */
export async function registerSwagger(app: FastifyInstance): Promise<void> {
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Jewelry Industry Platform API',
        description: 'سرویس API پلتفرم صنعت طلا و جواهر',
        version: '1.0.0',
      },
      servers: [{ url: 'http://localhost:3000', description: 'سرور توسعه' }],
      tags: [
        { name: 'health', description: 'سلامت و آمادگی سرویس' },
        { name: 'auth', description: 'احراز هویت و نشست' },
        { name: 'organizations', description: 'سازمان‌ها و پروفایل' },
        { name: 'memberships', description: 'عضویت‌ها و نقش‌ها' },
        { name: 'audit', description: 'ثبت رویدادهای حسابرسی' },
        { name: 'outbox', description: 'پیام‌های خارجه (outbox)' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'JWT Bearer token (فعال در P3.10؛ فعلاً اختیاری)',
          },
        },
      },
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });
}
