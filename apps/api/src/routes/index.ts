import type { FastifyInstance } from 'fastify';

/**
 * ثبت routeهای سرویس API.
 * routeهای سلامت در routes/health.ts ثبت می‌شوند و اینجا فقط routeهای دامنه‌ای اضافه می‌شوند.
 */
export function registerRoutes(app: FastifyInstance): void {
  app.get('/', async () => ({
    service: 'jip-api',
    status: 'ok',
    docs: '/docs',
  }));
}
