/**
 * Public API of the `audit` context.
 *
 * Other contexts may only import from this file, never from
 * `audit/domain`, `audit/application`, `audit/infrastructure` or
 * `audit/presentation` directly.
 */

export const AUDIT_CONTEXT = 'audit';

// domain
export { AuditEventAction } from './domain/audit-event.js';
export type { AuditEvent, CreateAuditEventInput } from './domain/audit-event.js';
export { createAuditEvent } from './domain/audit-event.js';

// domain — خطاها
export {
  AuditError,
  AuditWriteError,
} from './domain/errors.js';

// application — use caseها
export { recordAudit } from './application/record-audit.js';
export type {
  RecordAuditDeps,
  RecordAuditInput,
  RecordAuditOutput,
} from './application/record-audit.js';

// application — پورت‌ها
export type {
  AuditRepository,
} from './application/ports.js';

// infrastructure — پیاده‌سازی‌های in-memory برای تست
export {
  InMemoryAuditRepository,
} from './infrastructure/in-memory.repositories.js';

// presentation — routeها
export {
  registerAuditRoutes,
} from './presentation/audit.routes.js';
export type { AuditRoutesDeps } from './presentation/audit.routes.js';
