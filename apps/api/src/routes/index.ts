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
import {
  registerBillingRoutes,
  type BillingRoutesDeps,
} from '../contexts/billing/presentation/billing.routes.js';
import {
  registerCatalogRoutes,
  type CatalogRoutesDeps,
} from '../contexts/catalog/presentation/catalog.routes.js';
import {
  InMemoryFamilyRepository,
  InMemoryDesignRepository,
  InMemorySkuRepository,
  InMemoryVariantRepository,
} from '../contexts/catalog/infrastructure/in-memory.repositories.js';
import {
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
  InMemoryInvoiceRepository,
  InMemoryPaymentRepository,
  FakePaymentGateway,
} from '../contexts/billing/infrastructure/in-memory.repositories.js';
import {
  registerPartyRoutes,
  type PartyRoutesDeps,
} from '../contexts/parties/presentation/party.routes.js';
import {
  InMemoryPartyRepository,
  InMemoryContactRepository,
  InMemoryDocumentRepository,
  InMemoryDocumentStorage,
} from '../contexts/parties/infrastructure/in-memory.repositories.js';

/**
 * ثبت همه routeهای سرویس API.
 * routeهای سلامت، حسابرسی، خارجه و صورتحساب در اینجا ثبت می‌شوند.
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

  const billingDeps: BillingRoutesDeps = {
    planRepository: new InMemoryPlanRepository(),
    subscriptionRepository: new InMemorySubscriptionRepository(),
    invoiceRepository: new InMemoryInvoiceRepository(),
    paymentRepository: new InMemoryPaymentRepository(),
    paymentGateway: new FakePaymentGateway(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerBillingRoutes(app, billingDeps);

  const catalogDeps: CatalogRoutesDeps = {
    familyRepository: new InMemoryFamilyRepository(),
    designRepository: new InMemoryDesignRepository(),
    skuRepository: new InMemorySkuRepository(),
    variantRepository: new InMemoryVariantRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerCatalogRoutes(app, catalogDeps);

  const partyDeps: PartyRoutesDeps = {
    partyRepository: new InMemoryPartyRepository(),
    contactRepository: new InMemoryContactRepository(),
    documentRepository: new InMemoryDocumentRepository(),
    storage: new InMemoryDocumentStorage(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerPartyRoutes(app, partyDeps);
}
