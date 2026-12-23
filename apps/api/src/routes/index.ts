import type { FastifyInstance } from 'fastify';
import type { JipDb } from '@jip/database';
import { systemClock, uuidGenerator } from '../contexts/memberships/application/ports.js';
import { registerHealthRoutes } from './health.js';
import {
  registerAuditRoutes,
  type AuditRoutesDeps,
} from '../contexts/audit/presentation/audit.routes.js';
import {
  InMemoryAuditRepository,
} from '../contexts/audit/infrastructure/in-memory.repositories.js';
import { createKyselyAuditRepository } from '../contexts/audit/infrastructure/kysely.repositories.js';
import {
  registerOutboxRoutes,
  type OutboxRoutesDeps,
} from '../contexts/outbox/presentation/outbox.routes.js';
import {
  InMemoryOutboxRepository,
  InMemoryInboxRepository,
} from '../contexts/outbox/infrastructure/in-memory.repositories.js';
import {
  createKyselyOutboxRepository,
  createKyselyInboxRepository,
} from '../contexts/outbox/infrastructure/kysely.repositories.js';
import {
  registerBillingRoutes,
  type BillingRoutesDeps,
} from '../contexts/billing/presentation/billing.routes.js';
import {
  registerCatalogRoutes,
  type CatalogRoutesDeps,
} from '../contexts/catalog/presentation/catalog.routes.js';
import {
  InMemoryBrandRepository,
  InMemoryCategoryRepository,
  InMemoryFamilyRepository,
  InMemoryDesignRepository,
  InMemorySkuRepository,
  InMemoryVariantRepository,
} from '../contexts/catalog/infrastructure/in-memory.repositories.js';
import { InMemoryComplianceDataRepository, InMemoryPublicListingRepository } from '../contexts/catalog/infrastructure/compliance-listing.repository.js';
import {
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
  InMemoryInvoiceRepository,
  InMemoryPaymentRepository,
} from '../contexts/billing/infrastructure/in-memory.repositories.js';
import { createPaymentGateway } from '../contexts/billing/infrastructure/payment-gateway.js';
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
import {
  registerProductionRoutes,
  type ProductionRoutesDeps,
} from '../contexts/production/presentation/production.routes.js';
import {
  InMemoryProductionOrderRepository,
  InMemoryBomRepository,
  InMemoryRoutingRepository,
  InMemoryProductionAuditRepository,
  InMemoryKarigarRepository,
  InMemoryWorkOrderRepository,
  InMemoryJobTicketRepository,
  InMemoryMaterialTransactionRepository,
  InMemoryQcRepository,
  InMemoryFinishedGoodsReceiptRepository,
} from '../contexts/production/infrastructure/in-memory.repositories.js';
import {
  registerProcurementRoutes,
  type ProcurementRoutesDeps,
} from '../contexts/procurement/presentation/procurement.routes.js';
import {
  InMemoryRfqRepository,
  InMemoryQuotationRepository,
  InMemoryPurchaseOrderRepository,
  InMemoryChangeRequestRepository,
  InMemorySalesOrderRepository,
} from '../contexts/procurement/infrastructure/in-memory.repositories.js';
import {
  registerSalesRoutes,
  type SalesRoutesDeps,
} from '../contexts/sales/presentation/sales.routes.js';
import {
  registerPricingRoutes,
  type PricingRoutesDeps,
} from '../contexts/pricing/presentation/pricing.routes.js';
import {
  registerDocumentsRoutes,
  type DocumentsRoutesDeps,
} from '../contexts/documents/presentation/documents.routes.js';
import {
  InMemoryDocumentTemplateRepository,
  InMemoryTemplateVersionRepository,
  InMemoryStoredFileRepository,
} from '../contexts/documents/infrastructure/in-memory.repositories.js';
import { LocalFileService } from '../contexts/documents/infrastructure/file-service.js';
import {
  registerReportingRoutes,
  type ReportingRoutesDeps,
} from '../contexts/reporting/presentation/reporting.routes.js';
import {
  InMemoryExportJobRepository,
  InMemoryProjectionRepository,
} from '../contexts/reporting/infrastructure/in-memory.repositories.js';
import {
  registerDiscoveryRoutes,
  type DiscoveryRoutesDeps,
} from '../contexts/consumer-discovery/presentation/discovery.routes.js';
import {
  InMemorySellerProfileRepository,
  InMemoryInquiryRepository,
  InMemoryFavoriteRepository,
  InMemoryModerationRepository,
} from '../contexts/consumer-discovery/infrastructure/in-memory.repositories.js';
import {
  registerPlatformAdminRoutes,
  type PlatformAdminRoutesDeps,
} from '../contexts/platform-admin/presentation/platform-admin.routes.js';
import {
  InMemoryTenantRepository,
  InMemorySupportRepository,
  InMemoryProviderRepository,
  InMemoryAdminAuditRepository,
} from '../contexts/platform-admin/infrastructure/in-memory.repositories.js';
import { KyselyTenantRepository } from '../contexts/platform-admin/infrastructure/kysely.repositories.js';
import {
  registerAuthorizationRoutes,
  type AuthorizationRoutesDeps,
} from '../contexts/authorization/presentation/authorization.routes.js';
import { InMemoryRolePermissionRepository } from '../contexts/authorization/infrastructure/role-permission.repository.js';
import type { AuthorizationRole } from '../contexts/authorization/domain/permissions.js';
import {
  InMemoryApprovalRepository,
} from '../contexts/authorization/infrastructure/in-memory.repositories.js';
import {
  InMemoryPriceListRepository,
  InMemoryRuleRepository,
  InMemorySnapshotRepository as InMemoryPricingSnapshotRepository,
} from '../contexts/pricing/infrastructure/in-memory.repositories.js';
import { InMemoryRateObservationRepository } from '../contexts/pricing/infrastructure/observation.repository.js';
import {
  InMemoryShipmentRepository,
  InMemoryReturnRepository,
} from '../contexts/sales/infrastructure/in-memory.repositories.js';
import {
  registerKeifiRoutes,
  type KeifiRoutesDeps,
} from '../contexts/keifi/presentation/keifi.routes.js';
import {
  InMemoryTradeTemplateRepository,
  InMemoryTradeRepository,
  InMemoryDeliveryRepository,
  InMemoryPosTransactionRepository,
  InMemoryRepairOrderRepository,
} from '../contexts/keifi/infrastructure/in-memory.repositories.js';
import {
  registerImportRoutes,
  type ImportRoutesDeps,
} from '../contexts/import/presentation/import.routes.js';
import {
  InMemoryImportBatchRepository,
  InMemoryImportMappingRepository,
} from '../contexts/import/infrastructure/in-memory.repositories.js';
import {
  createDefaultIntakeRegistry,
} from '../contexts/import/infrastructure/intake.adapters.js';
import {
  registerComplianceRoutes,
  type ComplianceRoutesDeps,
} from '../contexts/compliance/presentation/compliance.routes.js';
import {
  InMemoryRulebookRepository,
  InMemoryInvoiceRepository as InMemoryComplianceInvoiceRepository,
} from '../contexts/compliance/infrastructure/in-memory.repositories.js';
import { complianceAdaptersFromProcessEnv } from '../contexts/compliance/infrastructure/adapter-factory.js';
import {
  registerOpsRoutes,
  type OpsRoutesDeps,
} from '../contexts/ops/presentation/ops.routes.js';
import {
  InMemoryMetricsRegistry,
} from '../contexts/ops/domain/metrics.js';
import {
  InMemoryLogRepository,
  InMemorySnapshotRepository,
} from '../contexts/ops/infrastructure/in-memory.repositories.js';
import {
  createSnapshotSource,
} from '../contexts/ops/application/snapshot-sources.js';
import {
  InMemoryReportInventoryRepository,
} from '../contexts/compliance/infrastructure/in-memory.repositories.js';

/**
 * ثبت همه routeهای سرویس API.
 * routeهای سلامت، حسابرسی، خارجه و صورتحساب در اینجا ثبت می‌شوند.
 */
import { registerIdentityRoutes, type IdentityRoutesDeps } from '../contexts/identity/presentation/identity.routes.js';
import { InMemoryUserRepository, InMemoryOtpRepository, InMemorySessionRepository } from '../contexts/identity/infrastructure/in-memory.repositories.js';
import { createKyselyOtpRepository } from '../contexts/identity/infrastructure/otp.repository.js';
import { createKyselySessionRepository } from '../contexts/identity/infrastructure/session.repository.js';
import { createKyselyUserRepository } from '../contexts/identity/infrastructure/user.repository.js';
import { InMemoryCredentialRepository } from '../contexts/identity/infrastructure/credential.repository.js';
import { createSmsProvider } from '../contexts/identity/infrastructure/sms-provider.js';
import { registerOrganizationRoutes, type OrganizationRoutesDeps } from '../contexts/organizations/presentation/organizations.routes.js';
import { InMemoryOrganizationRepository, InMemoryLocationRepository, InMemoryCapabilityRepository } from '../contexts/organizations/infrastructure/in-memory.repositories.js';
import { KyselyOrganizationRepository } from '../contexts/organizations/infrastructure/kysely.repositories.js';
import { registerMembershipRoutes, type MembershipRoutesDeps } from '../contexts/memberships/presentation/membership.routes.js';
import { InMemoryMembershipRepository, InMemoryInvitationRepository, InMemoryUserDirectory } from '../contexts/memberships/infrastructure/in-memory.repositories.js';
import {
  createKyselyMembershipRepository,
  createKyselyInvitationRepository,
  createKyselyUserDirectory,
} from '../contexts/memberships/infrastructure/kysely.repositories.js';
import { FakeInvitationSmsSender } from '../contexts/memberships/infrastructure/fake-sms-sender.js';
import { InMemoryMembershipRoleRepository } from '../contexts/memberships/infrastructure/membership-role.repository.js';
import { registerGoldLedgerRoutes, type GoldLedgerRoutesDeps } from '../contexts/gold-ledger/presentation/gold-ledger.routes.js';
import { InMemoryMetalAccountRepository, InMemoryMetalMovementRepository } from '../contexts/gold-ledger/infrastructure/in-memory.repositories.js';
import { registerFinancialRoutes, type FinancialRoutesDeps } from '../contexts/financial-accounting/presentation/financial.routes.js';
import { InMemoryAccountRepository, InMemoryJournalEntryRepository, InMemoryPartyLedgerRepository, InMemoryReceiptRepository, InMemoryPaymentRepository as InMemoryFaPaymentRepository } from '../contexts/financial-accounting/infrastructure/in-memory.repositories.js';
import { registerInventoryRoutes, type InventoryRoutesDeps } from '../contexts/inventory/presentation/inventory.routes.js';
import { InMemoryWarehouseRepository, InMemoryLocationRepository as InMemoryInventoryLocationRepository, InMemoryLotRepository, InMemoryReservationRepository, InMemoryStockMovementRepository } from '../contexts/inventory/infrastructure/in-memory.repositories.js';
import { registerNetworkRoutes, type NetworkRoutesDeps } from '../contexts/network/presentation/network.routes.js';
import { InMemoryRelationshipRepository, InMemoryConsentRepository } from '../contexts/network/infrastructure/in-memory.repositories.js';
import { InMemoryTradeReferenceRepository } from '../contexts/network/infrastructure/trade-reference.repository.js';
import { registerNotificationRoutes, type NotificationRoutesDeps } from '../contexts/notifications/presentation/notification.routes.js';
import { InMemoryNotificationRepository } from '../contexts/notifications/infrastructure/in-memory.repositories.js';

export interface RegisterRoutesOptions {
  /** secret هش OTP (env OTP_SECRET)؛ بدون آن routeهای identity سوار نمی‌شوند. */
  otpSecret?: string;
  /** secret امضای JWT (env JWT_SECRET)؛ بدون آن routeهای identity سوار نمی‌شوند. */
  jwtSecret?: string;
  /** کلید ادمین پلتفرم (env PLATFORM_ADMIN_KEY)؛ بدون آن routeهای ادمین سوار نمی‌شوند. */
  platformAdminKey?: string;
  /**
   * اتصال Kysely. وقتی داده شود، repositoryهای دارای پیاده‌سازی Kysely
   * (audit، outbox، identity، memberships) از پایگاه‌داده واقعی می‌خوانند.
   */
  db?: JipDb;
}

export function registerRoutes(app: FastifyInstance, opts?: RegisterRoutesOptions): void {
  app.get('/', async () => ({
    service: 'jip-api',
    status: 'ok',
    docs: '/docs',
  }));

  registerHealthRoutes(app);

  const auditDeps: AuditRoutesDeps = {
    auditRepository: opts?.db !== undefined
      ? createKyselyAuditRepository(opts.db)
      : new InMemoryAuditRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerAuditRoutes(app, auditDeps);

  const outboxDeps: OutboxRoutesDeps = {
    outboxRepository: opts?.db !== undefined
      ? createKyselyOutboxRepository(opts.db)
      : new InMemoryOutboxRepository(),
    inboxRepository: opts?.db !== undefined
      ? createKyselyInboxRepository(opts.db)
      : new InMemoryInboxRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerOutboxRoutes(app, outboxDeps);

  const billingDeps: BillingRoutesDeps = {
    planRepository: new InMemoryPlanRepository(),
    subscriptionRepository: new InMemorySubscriptionRepository(),
    invoiceRepository: new InMemoryInvoiceRepository(),
    paymentRepository: new InMemoryPaymentRepository(),
    paymentGateway: createPaymentGateway({
      nodeEnv: process.env.NODE_ENV,
      paymentProvider: process.env.PAYMENT_PROVIDER,
      paymentBaseUrl: process.env.PAYMENT_PROVIDER_BASE_URL,
      paymentApiKey: process.env.PAYMENT_PROVIDER_API_KEY,
      paymentTimeoutMs: Number(process.env.PAYMENT_PROVIDER_TIMEOUT_MS ?? 5000),
    }),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerBillingRoutes(app, billingDeps);

  const catalogDeps: CatalogRoutesDeps = {
    brandRepository: new InMemoryBrandRepository(),
    categoryRepository: new InMemoryCategoryRepository(),
    familyRepository: new InMemoryFamilyRepository(),
    designRepository: new InMemoryDesignRepository(),
    skuRepository: new InMemorySkuRepository(),
    variantRepository: new InMemoryVariantRepository(),
    complianceRepository: new InMemoryComplianceDataRepository(),
    listingRepository: new InMemoryPublicListingRepository(),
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

  const productionDeps: ProductionRoutesDeps = {
    productionOrderRepository: new InMemoryProductionOrderRepository(),
    bomRepository: new InMemoryBomRepository(),
    routingRepository: new InMemoryRoutingRepository(),
    productionAuditRepository: new InMemoryProductionAuditRepository(),
    karigarRepository: new InMemoryKarigarRepository(),
    workOrderRepository: new InMemoryWorkOrderRepository(),
    jobTicketRepository: new InMemoryJobTicketRepository(),
    materialTransactionRepository: new InMemoryMaterialTransactionRepository(),
    qcRepository: new InMemoryQcRepository(),
    finishedGoodsReceiptRepository: new InMemoryFinishedGoodsReceiptRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerProductionRoutes(app, productionDeps);

  const procurementDeps: ProcurementRoutesDeps = {
    rfqRepository: new InMemoryRfqRepository(),
    quotationRepository: new InMemoryQuotationRepository(),
    purchaseOrderRepository: new InMemoryPurchaseOrderRepository(),
    changeRequestRepository: new InMemoryChangeRequestRepository(),
    salesOrderRepository: new InMemorySalesOrderRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerProcurementRoutes(app, procurementDeps);

  const salesDeps: SalesRoutesDeps = {
    shipmentRepository: new InMemoryShipmentRepository(),
    returnRepository: new InMemoryReturnRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerSalesRoutes(app, salesDeps);

  const pricingDeps: PricingRoutesDeps = {
    priceLists: new InMemoryPriceListRepository(),
    rules: new InMemoryRuleRepository(),
    snapshots: new InMemoryPricingSnapshotRepository(),
    observations: new InMemoryRateObservationRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerPricingRoutes(app, pricingDeps);

  const documentsDeps: DocumentsRoutesDeps = {
    templates: new InMemoryDocumentTemplateRepository(),
    versions: new InMemoryTemplateVersionRepository(),
    files: new InMemoryStoredFileRepository(),
    storage: new LocalFileService(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerDocumentsRoutes(app, documentsDeps);

  const reportingDeps: ReportingRoutesDeps = {
    definitions: [
      {
        code: 'documents.files-by-owner', title: 'فایل‌های یک مالک', description: 'فایل‌های documents یک مالک خاص', formats: ['csv', 'json'], requiredParams: ['ownerType', 'ownerId'],
      },
      {
        code: 'pricing.lists-overview', title: 'نمای لیست‌های قیمت', description: 'لیست‌های قیمت به همراه تعداد قوانین', formats: ['csv', 'json'], requiredParams: [],
      },
    ],
    sources: {
      'documents.files-by-owner': async (org, params) => {
        const items = await documentsDeps.files.listByOwner(org, params.ownerType, params.ownerId);
        return {
          columns: ['id', 'fileName', 'mimeType', 'sizeBytes', 'templateId', 'templateVersion', 'isPrivate', 'uploadedAt'],
          rows: items.map((f) => ({
            id: f.id, fileName: f.fileName, mimeType: f.mimeType, sizeBytes: f.sizeBytes,
            templateId: f.templateId, templateVersion: f.templateVersion, isPrivate: f.isPrivate,
            uploadedAt: f.uploadedAt.toISOString(),
          })),
        };
      },
      'pricing.lists-overview': async (org) => {
        const lists = await pricingDeps.priceLists.list(org);
        const rows: Record<string, unknown>[] = [];
        for (const l of lists) {
          const rules = await pricingDeps.rules.listByList(org, l.id);
          rows.push({ id: l.id, code: l.code, name: l.name, isActive: l.isActive, ruleCount: rules.length });
        }
        return { columns: ['id', 'code', 'name', 'isActive', 'ruleCount'], rows };
      },
    },
    jobs: new InMemoryExportJobRepository(),
    projections: new InMemoryProjectionRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerReportingRoutes(app, reportingDeps);

  const discoveryDeps: DiscoveryRoutesDeps = {
    sellers: new InMemorySellerProfileRepository(),
    inquiries: new InMemoryInquiryRepository(),
    favorites: new InMemoryFavoriteRepository(),
    moderation: new InMemoryModerationRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerDiscoveryRoutes(app, discoveryDeps);

  const platformAdminDeps: PlatformAdminRoutesDeps = {
    tenants: opts?.db !== undefined
      ? new KyselyTenantRepository(opts.db)
      : new InMemoryTenantRepository(),
    support: new InMemorySupportRepository(),
    providers: new InMemoryProviderRepository(),
    audit: new InMemoryAdminAuditRepository(),
    outbox: {
      findById: async (id) => {
        const msg = await outboxDeps.outboxRepository.findById(id);
        if (msg === null) return null;
        return { id: msg.id, status: msg.status, attempts: msg.attempts };
      },
      requeue: async (id, now) => {
        const msg = await outboxDeps.outboxRepository.findById(id);
        if (msg === null) throw new Error('outbox message missing: ' + id);
        const next = await outboxDeps.outboxRepository.update({
          ...msg, status: 'pending', attempts: msg.attempts + 1,
          availableAt: now, processedAt: null,
        });
        return { id: next.id, status: next.status, attempts: next.attempts };
      },
    },
    probes: {
      tax: async () => {
        const started = Date.now();
        try {
          const q = await complianceDeps.taxPort.quote({ organizationId: 'platform-probe', taxableAmount: '1000' });
          return { ok: true, latencyMs: Date.now() - started, message: 'tax quote ok: ' + q.taxAmount };
        } catch (err) {
          return { ok: false, latencyMs: Date.now() - started, message: err instanceof Error ? err.message : 'tax probe failed' };
        }
      },
      rate: async () => {
        const started = Date.now();
        try {
          const q = await complianceDeps.ratePort.quote({ currency: 'XAU' });
          return { ok: true, latencyMs: Date.now() - started, message: 'rate ok: ' + q.rate + ' ' + q.currency };
        } catch (err) {
          return { ok: false, latencyMs: Date.now() - started, message: err instanceof Error ? err.message : 'rate probe failed' };
        }
      },
    },
    clock: systemClock,
    idGenerator: uuidGenerator,
    platformKey:
      opts?.platformAdminKey ??
      process.env.PLATFORM_ADMIN_KEY ??
      (process.env.NODE_ENV === 'production' ? '' : 'dev-platform-key'),
  };
  registerPlatformAdminRoutes(app, platformAdminDeps);

  // یک نمونه مشترک عضویت: هم routeهای memberships و هم roleResolver مجوزها از آن می‌خوانند.
  const membershipRepository = opts?.db !== undefined
    ? createKyselyMembershipRepository(opts.db)
    : new InMemoryMembershipRepository();

  const authorizationDeps: AuthorizationRoutesDeps = {
    approvals: new InMemoryApprovalRepository(),
    rolePermissions: new InMemoryRolePermissionRepository(),
    roleResolver: async ({ organizationId, userId }) => {
      const membership = await membershipRepository.findByOrganizationAndUser(organizationId, userId);
      if (membership === null || membership.status !== 'active') {
        return null;
      }
      return membership.role as AuthorizationRole;
    },
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerAuthorizationRoutes(app, authorizationDeps);

  const keifiDeps: KeifiRoutesDeps = {
    templateRepository: new InMemoryTradeTemplateRepository(),
    tradeRepository: new InMemoryTradeRepository(),
    deliveryRepository: new InMemoryDeliveryRepository(),
    posTransactionRepository: new InMemoryPosTransactionRepository(),
    repairOrderRepository: new InMemoryRepairOrderRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerKeifiRoutes(app, keifiDeps);

  const importDeps: ImportRoutesDeps = {
    batchRepository: new InMemoryImportBatchRepository(),
    mappingRepository: new InMemoryImportMappingRepository(),
    skuRepository: new InMemorySkuRepository(),
    designRepository: new InMemoryDesignRepository(),
    familyRepository: new InMemoryFamilyRepository(),
    categoryRepository: new InMemoryCategoryRepository(),
    idGenerator: uuidGenerator,
    clock: systemClock,
    parseIntake: (content, mime, filename) =>
      createDefaultIntakeRegistry().parseIntake(content, mime, filename),
  };
  registerImportRoutes(app, importDeps);

  const complianceDeps: ComplianceRoutesDeps = {
    rulebookRepository: new InMemoryRulebookRepository(),
    invoiceRepository: new InMemoryComplianceInvoiceRepository(),
    transactionRepository: new InMemoryPosTransactionRepository(),
    inventoryRepository: new InMemoryReportInventoryRepository(),
    ...complianceAdaptersFromProcessEnv(process.env),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerComplianceRoutes(app, complianceDeps);

  const opsDeps: OpsRoutesDeps = {
    metricsRegistry: new InMemoryMetricsRegistry(),
    logRepository: new InMemoryLogRepository(),
    snapshotRepository: new InMemorySnapshotRepository(),
    sources: [
      createSnapshotSource('catalog.brands', catalogDeps.brandRepository),
      createSnapshotSource('catalog.categories', catalogDeps.categoryRepository),
      createSnapshotSource('catalog.families', catalogDeps.familyRepository),
      createSnapshotSource('catalog.designs', catalogDeps.designRepository),
      createSnapshotSource('catalog.skus', catalogDeps.skuRepository),
      createSnapshotSource('catalog.variants', catalogDeps.variantRepository),
      createSnapshotSource('keifi.templates', keifiDeps.templateRepository),
      createSnapshotSource('keifi.trades', keifiDeps.tradeRepository),
      createSnapshotSource('keifi.deliveries', keifiDeps.deliveryRepository),
      createSnapshotSource('keifi.pos_transactions', keifiDeps.posTransactionRepository),
      createSnapshotSource('keifi.repair_orders', keifiDeps.repairOrderRepository),
      createSnapshotSource('import.batches', importDeps.batchRepository),
      createSnapshotSource('compliance.rulebooks', complianceDeps.rulebookRepository),
      createSnapshotSource('compliance.invoices', complianceDeps.invoiceRepository),
    ],
    startedAt: new Date(),
    idGenerator: () => uuidGenerator.generate(),
    clock: () => systemClock.now(),
  };

  const organizationRepository = opts?.db !== undefined
    ? new KyselyOrganizationRepository(opts.db)
    : new InMemoryOrganizationRepository();

  // Identity: OTP/session (SPEC API §3). بدون secrets سوار نمی‌شود.
  if (opts !== undefined && opts.otpSecret !== undefined && opts.jwtSecret !== undefined) {
    const identityDeps: IdentityRoutesDeps = {
      otpRepository: opts.db !== undefined
        ? createKyselyOtpRepository(opts.db)
        : new InMemoryOtpRepository(),
      userRepository: opts.db !== undefined
        ? createKyselyUserRepository(opts.db)
        : new InMemoryUserRepository(),
      sessionRepository: opts.db !== undefined
        ? createKyselySessionRepository(opts.db)
        : new InMemorySessionRepository(),
      smsProvider: createSmsProvider({
        nodeEnv: process.env.NODE_ENV,
        smsProvider: process.env.SMS_PROVIDER,
        smsBaseUrl: process.env.SMS_PROVIDER_BASE_URL,
        smsApiKey: process.env.SMS_PROVIDER_API_KEY,
        smsTimeoutMs: Number(process.env.SMS_PROVIDER_TIMEOUT_MS ?? 5000),
      }),
      credentialRepository: new InMemoryCredentialRepository(),
      clock: systemClock,
      idGenerator: uuidGenerator,
      otpSecret: opts.otpSecret,
      jwtSecret: opts.jwtSecret,
      // فقط در dev/test: کد OTP در پاسخ برگردانده می‌شود تا بدون پیامک واقعی بتوان وارد شد.
      exposeDevCode: process.env.NODE_ENV !== 'production',
      // کاربر تازه: سازمان شخصی + عضویت owner تا پس از ورود سازمانی برای کار داشته باشد.
      provisionNewUser: async ({ userId, phone }) => {
        const existing = await membershipRepository.listByUser?.(userId);
        if (existing !== undefined && existing.length > 0) {
          return;
        }
        const slugBase = 'personal-' + phone.slice(-4);
        const slug = (await organizationRepository.findBySlug(slugBase)) === null
          ? slugBase
          : slugBase + '-' + uuidGenerator.generate().slice(0, 6);
        const org = await organizationRepository.create({
          id: uuidGenerator.generate(),
          name: 'سازمان شخصی ' + phone,
          slug,
          type: 'retailer',
          status: 'active',
          createdAt: systemClock.now(),
          updatedAt: systemClock.now(),
        });
        await membershipRepository.create({
          id: uuidGenerator.generate(),
          organizationId: org.id,
          userId,
          role: 'owner',
          status: 'active',
          invitedBy: null,
          invitedAt: null,
          acceptedAt: systemClock.now(),
          createdAt: systemClock.now(),
          updatedAt: systemClock.now(),
        });
      },
    };
    registerIdentityRoutes(app, identityDeps);
  }

  const organizationDeps: OrganizationRoutesDeps = {
    organizationRepository,
    locationRepository: new InMemoryLocationRepository(),
    capabilityRepository: new InMemoryCapabilityRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerOrganizationRoutes(app, organizationDeps);

  const membershipDeps: MembershipRoutesDeps = {
    membershipRepository,
    invitationRepository: opts?.db !== undefined
      ? createKyselyInvitationRepository(opts.db)
      : new InMemoryInvitationRepository(),
    userDirectory: opts?.db !== undefined
      ? createKyselyUserDirectory(opts.db)
      : new InMemoryUserDirectory(),
    smsSender: new FakeInvitationSmsSender(),
    roleRepository: new InMemoryMembershipRoleRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerMembershipRoutes(app, membershipDeps);

  const metalAccountRepository = new InMemoryMetalAccountRepository();
  const metalMovementRepository = new InMemoryMetalMovementRepository();
  const goldLedgerDeps: GoldLedgerRoutesDeps = {
    metalAccountRepository,
    metalMovementRepository,
    idGenerator: uuidGenerator,
    createMetalAccountDeps: { metalAccountRepository, idGenerator: uuidGenerator },
  };
  registerGoldLedgerRoutes(app, goldLedgerDeps);

  const financialDeps: FinancialRoutesDeps = {
    accountRepository: new InMemoryAccountRepository(),
    journalEntryRepository: new InMemoryJournalEntryRepository(),
    partyLedgerRepository: new InMemoryPartyLedgerRepository(),
    receiptRepository: new InMemoryReceiptRepository(),
    paymentRepository: new InMemoryFaPaymentRepository(),
  };
  registerFinancialRoutes(app, financialDeps);

  const inventoryDeps: InventoryRoutesDeps = {
    warehouseRepository: new InMemoryWarehouseRepository(),
    locationRepository: new InMemoryInventoryLocationRepository(),
    lotRepository: new InMemoryLotRepository(),
    reservationRepository: new InMemoryReservationRepository(),
    stockMovementRepository: new InMemoryStockMovementRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerInventoryRoutes(app, inventoryDeps);

  const networkDeps: NetworkRoutesDeps = {
    relationshipRepository: new InMemoryRelationshipRepository(),
    consentRepository: new InMemoryConsentRepository(),
    tradeReferences: new InMemoryTradeReferenceRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerNetworkRoutes(app, networkDeps);

  const notificationDeps: NotificationRoutesDeps = {
    notificationRepository: new InMemoryNotificationRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerNotificationRoutes(app, notificationDeps);
  registerOpsRoutes(app, opsDeps);
}
