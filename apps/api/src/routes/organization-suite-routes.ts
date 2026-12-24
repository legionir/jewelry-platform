/**
 * @jip/api — ثبت routeهای سازمان، عضویت، دفتر طلا، مالی، انبار، شبکه و اعلان‌ها.
 * برای رعایت سقف ۶۰۰ خط (ADR-020) از routes/index.ts جدا شده است.
 */

import type { FastifyInstance } from 'fastify';
import type { JipDb } from '@jip/database';
import { systemClock, uuidGenerator } from '../contexts/memberships/application/ports.js';
import {
  registerOrganizationRoutes,
  type OrganizationRoutesDeps,
} from '../contexts/organizations/presentation/organizations.routes.js';
import {
  InMemoryLocationRepository,
  InMemoryCapabilityRepository,
} from '../contexts/organizations/infrastructure/in-memory.repositories.js';
import {
  registerMembershipRoutes,
  type MembershipRoutesDeps,
} from '../contexts/memberships/presentation/membership.routes.js';
import {
  InMemoryInvitationRepository,
  InMemoryUserDirectory,
} from '../contexts/memberships/infrastructure/in-memory.repositories.js';
import {
  createKyselyInvitationRepository,
  createKyselyUserDirectory,
} from '../contexts/memberships/infrastructure/kysely.repositories.js';
import { FakeInvitationSmsSender } from '../contexts/memberships/infrastructure/fake-sms-sender.js';
import { InMemoryMembershipRoleRepository } from '../contexts/memberships/infrastructure/membership-role.repository.js';
import {
  registerGoldLedgerRoutes,
  type GoldLedgerRoutesDeps,
} from '../contexts/gold-ledger/presentation/gold-ledger.routes.js';
import {
  InMemoryMetalAccountRepository,
  InMemoryMetalMovementRepository,
} from '../contexts/gold-ledger/infrastructure/in-memory.repositories.js';
import {
  KyselyMetalAccountRepository,
  KyselyMetalMovementRepository,
} from '../contexts/gold-ledger/infrastructure/kysely.repositories.js';
import {
  KyselyInventoryLocationRepository,
  KyselyLotRepository,
  KyselyReservationRepository,
  KyselyStockMovementRepository,
  KyselyWarehouseRepository,
} from '../contexts/inventory/infrastructure/kysely.repositories.js';
import {
  registerFinancialRoutes,
  type FinancialRoutesDeps,
} from '../contexts/financial-accounting/presentation/financial.routes.js';
import {
  KyselyAccountRepository,
  KyselyFaAuditRepository,
  KyselyFaPaymentRepository,
  KyselyFaReceiptRepository,
  KyselyFiscalPeriodRepository,
  KyselyJournalEntryRepository,
  KyselyJournalReviewRepository,
  KyselyPartyLedgerRepository,
  KyselyReconciliationRepository,
} from '../contexts/financial-accounting/infrastructure/kysely.repositories.js';
import {
  InMemoryAccountRepository,
  InMemoryJournalEntryRepository,
  InMemoryPartyLedgerRepository,
  InMemoryReceiptRepository,
  InMemoryPaymentRepository as InMemoryFaPaymentRepository,
  InMemoryFiscalPeriodRepository,
  InMemoryReconciliationRepository,
  InMemoryAuditRepository,
  InMemoryJournalReviewRepository,
} from '../contexts/financial-accounting/infrastructure/in-memory.repositories.js';
import {
  registerFinancialOpsRoutes,
  type FinancialOpsRoutesDeps,
} from '../contexts/financial-accounting/presentation/financial-ops.routes.js';
import { KyselySettlementRepository } from '../contexts/financial-accounting/infrastructure/kysely.settlement.repository.js';
import { InMemorySettlementRepository } from '../contexts/financial-accounting/infrastructure/in-memory.settlement.repository.js';
import {
  createPgAtomicPostingExecutor,
  InMemoryAtomicPostingExecutor,
} from '../contexts/shared/infrastructure/atomic-posting.js';
import { InMemoryOutboxRepository } from '../contexts/outbox/infrastructure/in-memory.repositories.js';
import { createKyselyOutboxRepository } from '../contexts/outbox/infrastructure/kysely.repositories.js';
import {
  registerConsumerOrdersRoutes,
} from '../contexts/consumer-orders/presentation/consumer-orders.routes.js';
import { KyselyConsumerOrderRepository } from '../contexts/consumer-orders/infrastructure/kysely.consumer-order.repository.js';
import { InMemoryConsumerOrderRepository } from '../contexts/consumer-orders/infrastructure/in-memory.consumer-order.repository.js';
import type { OutboxMessage } from '../contexts/outbox/domain/outbox-message.js';
import {
  registerInventoryRoutes,
  type InventoryRoutesDeps,
} from '../contexts/inventory/presentation/inventory.routes.js';
import {
  InMemoryWarehouseRepository,
  InMemoryLocationRepository as InMemoryInventoryLocationRepository,
  InMemoryLotRepository,
  InMemoryReservationRepository,
  InMemoryStockMovementRepository,
} from '../contexts/inventory/infrastructure/in-memory.repositories.js';
import {
  registerNetworkRoutes,
  type NetworkRoutesDeps,
} from '../contexts/network/presentation/network.routes.js';
import {
  InMemoryRelationshipRepository,
  InMemoryConsentRepository,
} from '../contexts/network/infrastructure/in-memory.repositories.js';
import {
  KyselyConsentRepository,
  KyselyRelationshipRepository,
} from '../contexts/network/infrastructure/kysely.repositories.js';
import { InMemoryTradeReferenceRepository } from '../contexts/network/infrastructure/trade-reference.repository.js';
import {
  registerNotificationRoutes,
  type NotificationRoutesDeps,
} from '../contexts/notifications/presentation/notification.routes.js';
import { KyselyNotificationRepository } from '../contexts/notifications/infrastructure/kysely.repositories.js';
import { InMemoryNotificationRepository } from '../contexts/notifications/infrastructure/in-memory.repositories.js';
import { buildNotificationDeliveryDeps } from './notification-delivery-deps.js';
import type { PaymentGateway } from '../contexts/billing/application/ports.js';
import { FakePaymentGateway } from '../contexts/billing/infrastructure/fake-payment-gateway.js';


export interface OrganizationSuiteDeps {
  organizationRepository: OrganizationRoutesDeps['organizationRepository'];
  membershipRepository: MembershipRoutesDeps['membershipRepository'];
  db?: JipDb;
  /** مخازن billing برای شروع خودکار trial هنگام ایجاد سازمان. */
  billing?: {
    planRepository: import('../contexts/billing/application/ports.js').PlanRepository;
    subscriptionRepository: import('../contexts/billing/application/ports.js').SubscriptionRepository;
    paymentGateway?: PaymentGateway;
  };
}

export function registerOrganizationSuite(app: FastifyInstance, deps: OrganizationSuiteDeps): void {
  const { organizationRepository, membershipRepository, db, billing } = deps;

  const organizationDeps: OrganizationRoutesDeps = {
    organizationRepository,
    locationRepository: new InMemoryLocationRepository(),
    capabilityRepository: new InMemoryCapabilityRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
    ...(billing !== undefined
      ? {
          onOrganizationCreated: async (organization: { id: string; type: string }): Promise<void> => {
            if (await billing.subscriptionRepository.findByOrganization(organization.id) !== null) return;
            const plans = await billing.planRepository.list();
            const active = plans.filter((plan) => plan.isActive);
            const plan = active.find((candidate) => candidate.code === 'starter') ?? active[0];
            if (plan === undefined) return;
            const { createSubscriptionUseCase } = await import('../contexts/billing/application/create-subscription.js');
            const { uuidGenerator: uuid } = await import('../contexts/billing/application/ports.js');
            await createSubscriptionUseCase(
              {
                planRepository: billing.planRepository,
                subscriptionRepository: billing.subscriptionRepository,
                idGenerator: uuid,
                clock: systemClock,
              },
              { organizationId: organization.id, planId: plan.id, startAsTrial: true },
            );
          },
        }
      : {}),
  };
  registerOrganizationRoutes(app, organizationDeps);

  const membershipDeps: MembershipRoutesDeps = {
    membershipRepository,
    invitationRepository: db !== undefined
      ? createKyselyInvitationRepository(db)
      : new InMemoryInvitationRepository(),
    userDirectory: db !== undefined
      ? createKyselyUserDirectory(db)
      : new InMemoryUserDirectory(),
    smsSender: new FakeInvitationSmsSender(),
    roleRepository: new InMemoryMembershipRoleRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerMembershipRoutes(app, membershipDeps);

  const metalAccountRepository = db !== undefined
    ? new KyselyMetalAccountRepository(db)
    : new InMemoryMetalAccountRepository();
  const metalMovementRepository = db !== undefined
    ? new KyselyMetalMovementRepository(db)
    : new InMemoryMetalMovementRepository();
  const goldLedgerDeps: GoldLedgerRoutesDeps = {
    metalAccountRepository,
    metalMovementRepository,
    idGenerator: uuidGenerator,
    createMetalAccountDeps: { metalAccountRepository, idGenerator: uuidGenerator },
  };
  registerGoldLedgerRoutes(app, goldLedgerDeps);

  const accountRepository = db !== undefined ? new KyselyAccountRepository(db) : new InMemoryAccountRepository();
  const journalEntryRepository = db !== undefined
    ? new KyselyJournalEntryRepository(db)
    : new InMemoryJournalEntryRepository();
  const partyLedgerRepository = db !== undefined
    ? new KyselyPartyLedgerRepository(db)
    : new InMemoryPartyLedgerRepository();
  const fiscalPeriodRepository = db !== undefined
    ? new KyselyFiscalPeriodRepository(db)
    : new InMemoryFiscalPeriodRepository();
  const financialDeps: FinancialRoutesDeps = {
    accountRepository,
    journalEntryRepository,
    partyLedgerRepository,
    receiptRepository: db !== undefined ? new KyselyFaReceiptRepository(db) : new InMemoryReceiptRepository(),
    paymentRepository: db !== undefined ? new KyselyFaPaymentRepository(db) : new InMemoryFaPaymentRepository(),
    fiscalPeriodRepository,
  };
  registerFinancialRoutes(app, financialDeps);

  const settlementRepository = db !== undefined
    ? new KyselySettlementRepository(db)
    : new InMemorySettlementRepository();
  const inMemoryOutbox = new InMemoryOutboxRepository();
  const atomicPosting = db !== undefined
    ? createPgAtomicPostingExecutor(db)
    : new InMemoryAtomicPostingExecutor({
        insertJournalEntry: async (entry) => {
          await journalEntryRepository.create(entry);
        },
        insertPartyLedgerEntry: async (entry) => {
          await partyLedgerRepository.create(entry);
        },
        appendMetalMovement: async (movement) => {
          await metalMovementRepository.append(movement);
        },
        appendStockMovement: async (movement) => {
          const stockRepo = inventoryDeps.stockMovementRepository as unknown as {
            append?: (item: typeof movement) => Promise<unknown>;
          };
          if (typeof stockRepo.append === 'function') await stockRepo.append(movement);
        },
        insertSettlement: async (settlement) => {
          await (settlementRepository as InMemorySettlementRepository).create(settlement);
        },
        enqueueOutbox: async (message) => {
          await inMemoryOutbox.create(message as OutboxMessage);
        },
      });
  const financialOpsDeps: FinancialOpsRoutesDeps = {
    accountRepository,
    journalEntryRepository,
    partyLedgerRepository,
    fiscalPeriodRepository,
    reconciliationRepository: db !== undefined
      ? new KyselyReconciliationRepository(db)
      : new InMemoryReconciliationRepository(),
    auditRepository: db !== undefined ? new KyselyFaAuditRepository(db) : new InMemoryAuditRepository(),
    journalReviewRepository: db !== undefined
      ? new KyselyJournalReviewRepository(db)
      : new InMemoryJournalReviewRepository(),
    settlementRepository,
    atomicPosting,
  };
  registerFinancialOpsRoutes(app, financialOpsDeps);

  const inventoryDeps: InventoryRoutesDeps = {
    warehouseRepository: db !== undefined ? new KyselyWarehouseRepository(db) : new InMemoryWarehouseRepository(),
    locationRepository: db !== undefined
      ? new KyselyInventoryLocationRepository(db)
      : new InMemoryInventoryLocationRepository(),
    lotRepository: db !== undefined ? new KyselyLotRepository(db) : new InMemoryLotRepository(),
    reservationRepository: db !== undefined ? new KyselyReservationRepository(db) : new InMemoryReservationRepository(),
    stockMovementRepository: db !== undefined
      ? new KyselyStockMovementRepository(db)
      : new InMemoryStockMovementRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerInventoryRoutes(app, inventoryDeps);

  const networkDeps: NetworkRoutesDeps = {
    relationshipRepository: db !== undefined ? new KyselyRelationshipRepository(db) : new InMemoryRelationshipRepository(),
    consentRepository: db !== undefined ? new KyselyConsentRepository(db) : new InMemoryConsentRepository(),
    tradeReferences: new InMemoryTradeReferenceRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerNetworkRoutes(app, networkDeps);

  const notificationDeps: NotificationRoutesDeps = {
    notificationRepository: db !== undefined
      ? new KyselyNotificationRepository(db)
      : new InMemoryNotificationRepository(),
    provider: buildNotificationDeliveryDeps(db).provider,
    clock: systemClock,
    idGenerator: uuidGenerator,
  };

  registerNotificationRoutes(app, notificationDeps);

  const consumerOrderDeps = {
    paymentGateway: billing?.paymentGateway ?? new FakePaymentGateway(),
    orders: db !== undefined
      ? new KyselyConsumerOrderRepository(db)
      : new InMemoryConsumerOrderRepository(),
    outbox: db !== undefined ? createKyselyOutboxRepository(db) : new InMemoryOutboxRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerConsumerOrdersRoutes(app, consumerOrderDeps);
}
