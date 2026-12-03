import type { FastifyInstance } from 'fastify';
import { systemClock, uuidGenerator } from '../contexts/memberships/application/ports.js';
import { registerHealthRoutes } from './health.js';
import {
  registerAuditRoutes,
  type AuditRoutesDeps,
} from '../contexts/audit/presentation/audit.routes.js';
import {
  InMemoryAuditRepository,
} from '../contexts/audit/infrastructure/in-memory.repositories.js';
import {
  registerOutboxRoutes,
  type OutboxRoutesDeps,
} from '../contexts/outbox/presentation/outbox.routes.js';
import {
  InMemoryOutboxRepository,
  InMemoryInboxRepository,
} from '../contexts/outbox/infrastructure/in-memory.repositories.js';

/**
 * ثبت همه routeهای سرویس API.
 * routeهای سلامت، حسابرسی و خارجه در اینجا ثبت می‌شوند.
 */
export function registerRoutes(app: FastifyInstance): void {
  app.get('/', async () => ({
    service: 'jip-api',
    status: 'ok',
    docs: '/docs',
  }));

  registerHealthRoutes(app);

  const auditDeps: AuditRoutesDeps = {
    auditRepository: new InMemoryAuditRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerAuditRoutes(app, auditDeps);

  const outboxDeps: OutboxRoutesDeps = {
    outboxRepository: new InMemoryOutboxRepository(),
    inboxRepository: new InMemoryInboxRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerOutboxRoutes(app, outboxDeps);
}
