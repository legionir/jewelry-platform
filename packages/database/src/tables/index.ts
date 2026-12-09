/**
 * @jip/database — barrel جدول‌های per-context.
 *
 * schema.ts این barrel را دوباره export می‌کند تا مسیرهای import موجود
 * (../schema.ts) بدون تغییر بمانند.
 */

export * from './billing.ts';
export * from './catalog-taxonomy.ts';
export * from './gold-inventory.ts';
export * from './financial-accounting.ts';
export * from './production.ts';
export * from './commerce.ts';
export * from './documents-discovery.ts';
export * from './platform.ts';
