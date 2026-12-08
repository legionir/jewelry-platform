/**
 * Public API of the `outbox` context.
 *
 * Other contexts may only import from this file, never from
 * `outbox/domain`, `outbox/application`, `outbox/infrastructure` or
 * `outbox/presentation` directly.
 */

export const OUTBOX_CONTEXT = 'outbox';

// domain
export { OutboxStatus } from './domain/outbox-message.js';
export type { OutboxMessage, CreateOutboxMessageInput } from './domain/outbox-message.js';
export {
  createOutboxMessage,
  markSent,
  markFailed,
  computeBackoffDelayMs,
  scheduleRetry,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS,
} from './domain/outbox-message.js';
export type { InboxMessage, CreateInboxMessageInput } from './domain/inbox-message.js';
export {
  createInboxMessage,
  markProcessed,
} from './domain/inbox-message.js';

// domain — خطاها
export {
  OutboxError,
  InboxError,
} from './domain/errors.js';

// application — use caseها
export { publishOutbox } from './application/publish-outbox.js';
export type {
  PublishOutboxDeps,
  PublishOutboxInput,
  PublishOutboxOutput,
} from './application/publish-outbox.js';
export { processOutbox } from './application/process-outbox.js';
export type {
  ProcessOutboxDeps,
  ProcessOutboxOutput,
} from './application/process-outbox.js';
export { consumeInbox } from './application/consume-inbox.js';
export type {
  ConsumeInboxDeps,
  ConsumeInboxOutput,
} from './application/consume-inbox.js';
export { receiveInbox } from './application/receive-inbox.js';
export type {
  ReceiveInboxDeps,
  ReceiveInboxInput,
  ReceiveInboxOutput,
} from './application/receive-inbox.js';

// application — پورت‌ها
export type {
  OutboxRepository,
  InboxRepository,
} from './application/ports.js';

// infrastructure — پیاده‌سازی‌های in-memory برای تست
export {
  InMemoryOutboxRepository,
  InMemoryInboxRepository,
} from './infrastructure/in-memory.repositories.js';

// presentation — routeها
export {
  registerOutboxRoutes,
} from './presentation/outbox.routes.js';
export type { OutboxRoutesDeps } from './presentation/outbox.routes.js';
