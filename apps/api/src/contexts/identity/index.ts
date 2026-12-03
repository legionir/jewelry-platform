/**
 * Identity context — نقطه ورود و composition سبک.
 *
 * این فایل وابستگی‌های context را در یک شیء جمع می‌کند تا routeها بدون
 * وابستگی مستقیم به Kysely/Fastify بتوانند از آن استفاده کنند.
 */

export * from './domain/user.js';
export * from './domain/otp.js';
export * from './domain/session.js';
export * from './domain/jwt.js';
export * from './domain/errors.js';
export * from './application/ports.js';
export * from './application/rate-limit.js';
export * from './application/request-otp.js';
export * from './application/verify-otp.js';
export * from './application/refresh-session.js';
export * from './application/logout.js';
export * from './infrastructure/sms-provider.js';
export * from './infrastructure/in-memory.repositories.js';
export * from './presentation/identity.routes.js';
