/**
 * Public API of the `shared` context.
 *
 * Other contexts may only import from this file (or from `@jip/*` packages),
 * never from `shared/domain`, `shared/application`, `shared/infrastructure`
 * or `shared/presentation` directly.
 */
export * from './domain/errors.js';
export * from './domain/types.js';
