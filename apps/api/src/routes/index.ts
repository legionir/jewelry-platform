import type { FastifyInstance } from 'fastify';
import type { JipDb } from '@jip/database';
import { systemClock, uuidGenerator } from '../contexts/memberships/application/ports.js';
import { registerHealthRoutes } from './health.js';
import { keifiTransactionsForReport } from '../contexts/compliance/infrastructure/keifi-pos-report.adapter.js';
import { buildNotificationDeliveryDeps } from './notification-delivery-deps.js';
import {
  registerAuditRoutes,
  type AuditRoutesDeps,
} from '../contexts/audit/presentation/audit.routes.js';
import { InMemoryAuditRepository } from '../contexts/audit/infrastructure/in-memory.repositories.js';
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
  KyselyInvoiceRepository,
  KyselyPaymentRepository,
  KyselyPlanRepository,
  KyselySubscriptionRepository,
} from '../contexts/billing/infrastructure/kysely.repositories.js';
import {
  KyselyBrandRepository,
  KyselyCategoryRepository,
  KyselyDesignRepository,
  KyselyFamilyRepository,
  KyselySkuRepository,
  KyselyVariantRepository,
} from '../contexts/catalog/infrastructure/kysely.repositories.js';
import {
  KyselyContactRepository,
  KyselyDocumentRepository,
  KyselyPartyRepository,
} from '../contexts/parties/infrastructure/kysely.repositories.js';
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
import {
  InMemoryComplianceDataRepository,
  InMemoryPublicListingRepository,
} from '../contexts/catalog/infrastructure/compliance-listing.repository.js';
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
import { registerProductionRoutes } from '../contexts/production/presentation/production.routes.js';
import { buildProductionDeps } from './production-wiring.js';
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
  KyselyRfqRepository,
  KyselyQuotationRepository,
  KyselyPurchaseOrderRepository,
  KyselyChangeRequestRepository,
  KyselySalesOrderRepository,
} from '../contexts/procurement/infrastructure/kysely.repositories.js';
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
import {
  KyselyFileRepository,
  KyselyTemplateRepository,
  KyselyTemplateVersionRepository,
} from '../contexts/documents/infrastructure/kysely.repositories.js';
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
  KyselyFavoriteRepository,
  KyselyInquiryRepository,
  KyselyModerationRepository,
  KyselySellerProfileRepository,
} from '../contexts/consumer-discovery/infrastructure/kysely.repositories.js';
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
import {
  KyselyApprovalRepository,
  KyselyRolePermissionRepository,
} from '../contexts/authorization/infrastructure/kysely.repositories.js';
import type { AuthorizationRole } from '../contexts/authorization/domain/permissions.js';
import { InMemoryApprovalRepository } from '../contexts/authorization/infrastructure/in-memory.repositories.js';
import {
  InMemoryPriceListRepository,
  InMemoryRuleRepository,
  InMemorySnapshotRepository as InMemoryPricingSnapshotRepository,
} from '../contexts/pricing/infrastructure/in-memory.repositories.js';
import { InMemoryRateObservationRepository } from '../contexts/pricing/infrastructure/observation.repository.js';
import {
  KyselyPriceListRepository,
  KyselyRateObservationRepository,
  KyselyRuleRepository,
  KyselySnapshotRepository,
} from '../contexts/pricing/infrastructure/kysely.repositories.js';
import {
  InMemoryShipmentRepository,
  InMemoryReturnRepository,
} from '../contexts/sales/infrastructure/in-memory.repositories.js';
import {
  KyselyReturnRepository,
  KyselyShipmentRepository,
} from '../contexts/sales/infrastructure/kysely.repositories.js';
import { InMemoryPosTransactionRepository } from '../contexts/keifi/infrastructure/in-memory.repositories.js';
import {
  registerComplianceRoutes,
  type ComplianceRoutesDeps,
} from '../contexts/compliance/presentation/compliance.routes.js';
import { KyselyRulebookRepository, KyselyComplianceInvoiceRepository } from '../contexts/compliance/infrastructure/kysely.repositories.js';
import {
  InMemoryRulebookRepository,
  InMemoryInvoiceRepository as InMemoryComplianceInvoiceRepository,
} from '../contexts/compliance/infrastructure/in-memory.repositories.js';
import { complianceAdaptersFromProcessEnv } from '../contexts/compliance/infrastructure/adapter-factory.js';
import { InMemoryReportInventoryRepository } from '../contexts/compliance/infrastructure/in-memory.repositories.js';
/**
 * ثبت همه routeهای سرویس API.
 * routeهای سلامت، حسابرسی، خارجه و صورتحساب در اینجا ثبت می‌شوند.
 */
import { registerIdentityRoutes, type IdentityRoutesDeps } from '../contexts/identity/presentation/identity.routes.js';
import {
  InMemoryUserRepository,
  InMemoryOtpRepository,
  InMemorySessionRepository,
} from '../contexts/identity/infrastructure/in-memory.repositories.js';
import { createKyselyOtpRepository } from '../contexts/identity/infrastructure/otp.repository.js';
import { createKyselySessionRepository } from '../contexts/identity/infrastructure/session.repository.js';
import { createKyselyUserRepository } from '../contexts/identity/infrastructure/user.repository.js';
import { InMemoryCredentialRepository } from '../contexts/identity/infrastructure/credential.repository.js';
import { createSmsProvider } from '../contexts/identity/infrastructure/sms-provider.js';
import { InMemoryOrganizationRepository } from '../contexts/organizations/infrastructure/in-memory.repositories.js';
import { KyselyOrganizationRepository } from '../contexts/organizations/infrastructure/kysely.repositories.js';
import type { MembershipRepository } from '../contexts/memberships/application/ports.js';
import { InMemoryMembershipRepository } from '../contexts/memberships/infrastructure/in-memory.repositories.js';
import { createKyselyMembershipRepository } from '../contexts/memberships/infrastructure/kysely.repositories.js';
import { registerOperationalRoutes } from './operational-routes.js';
import { registerOrganizationSuite } from './organization-suite-routes.js';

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
  /**
   * مخزن عضویت مشترک با access-control؛ اگر داده نشود از db یا in-memory ساخته می‌شود.
   */
  membershipRepository?: MembershipRepository;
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

  const billingPlatformKey =
    opts?.platformAdminKey ??
    process.env.PLATFORM_ADMIN_KEY ??
    (process.env.NODE_ENV === 'production' ? '' : 'dev-platform-key');
  const billingDeps: BillingRoutesDeps = {
    planRepository: opts?.db !== undefined ? new KyselyPlanRepository(opts.db) : new InMemoryPlanRepository(),
    subscriptionRepository: opts?.db !== undefined
      ? new KyselySubscriptionRepository(opts.db)
      : new InMemorySubscriptionRepository(),
    invoiceRepository: opts?.db !== undefined ? new KyselyInvoiceRepository(opts.db) : new InMemoryInvoiceRepository(),
    paymentRepository: opts?.db !== undefined ? new KyselyPaymentRepository(opts.db) : new InMemoryPaymentRepository(),
    paymentGateway: createPaymentGateway({
      nodeEnv: process.env.NODE_ENV,
      paymentProvider: process.env.PAYMENT_PROVIDER,
      paymentBaseUrl: process.env.PAYMENT_PROVIDER_BASE_URL,
      paymentApiKey: process.env.PAYMENT_PROVIDER_API_KEY,
      paymentTimeoutMs: Number(process.env.PAYMENT_PROVIDER_TIMEOUT_MS ?? 5000),
    }),
    clock: systemClock,
    idGenerator: uuidGenerator,
    notifications: buildNotificationDeliveryDeps(opts?.db),
    ...(billingPlatformKey !== '' ? { platformKey: billingPlatformKey } : {}),
  };
  registerBillingRoutes(app, billingDeps);

  const db = opts?.db;
  const catalogDeps: CatalogRoutesDeps = {
    brandRepository: db !== undefined ? new KyselyBrandRepository(db) : new InMemoryBrandRepository(),
    categoryRepository: db !== undefined ? new KyselyCategoryRepository(db) : new InMemoryCategoryRepository(),
    familyRepository: db !== undefined ? new KyselyFamilyRepository(db) : new InMemoryFamilyRepository(),
    designRepository: db !== undefined ? new KyselyDesignRepository(db) : new InMemoryDesignRepository(),
    skuRepository: db !== undefined ? new KyselySkuRepository(db) : new InMemorySkuRepository(),
    variantRepository: db !== undefined ? new KyselyVariantRepository(db) : new InMemoryVariantRepository(),
    complianceRepository: new InMemoryComplianceDataRepository(),
    listingRepository: new InMemoryPublicListingRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerCatalogRoutes(app, catalogDeps);

  const partyDeps: PartyRoutesDeps = {
    partyRepository: db !== undefined ? new KyselyPartyRepository(db) : new InMemoryPartyRepository(),
    contactRepository: db !== undefined ? new KyselyContactRepository(db) : new InMemoryContactRepository(),
    documentRepository: db !== undefined ? new KyselyDocumentRepository(db) : new InMemoryDocumentRepository(),
    storage: new InMemoryDocumentStorage(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerPartyRoutes(app, partyDeps);

  registerProductionRoutes(app, buildProductionDeps(db));

  const procurementDeps: ProcurementRoutesDeps = {
    rfqRepository: db !== undefined ? new KyselyRfqRepository(db) : new InMemoryRfqRepository(),
    quotationRepository: db !== undefined ? new KyselyQuotationRepository(db) : new InMemoryQuotationRepository(),
    purchaseOrderRepository: db !== undefined
      ? new KyselyPurchaseOrderRepository(db)
      : new InMemoryPurchaseOrderRepository(),
    changeRequestRepository: db !== undefined
      ? new KyselyChangeRequestRepository(db)
      : new InMemoryChangeRequestRepository(),
    salesOrderRepository: db !== undefined
      ? new KyselySalesOrderRepository(db)
      : new InMemorySalesOrderRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerProcurementRoutes(app, procurementDeps);

  const salesDeps: SalesRoutesDeps = {
    shipmentRepository: db !== undefined ? new KyselyShipmentRepository(db) : new InMemoryShipmentRepository(),
    returnRepository: db !== undefined ? new KyselyReturnRepository(db) : new InMemoryReturnRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerSalesRoutes(app, salesDeps);

  const pricingDeps: PricingRoutesDeps = {
    priceLists: db !== undefined ? new KyselyPriceListRepository(db) : new InMemoryPriceListRepository(),
    rules: db !== undefined ? new KyselyRuleRepository(db) : new InMemoryRuleRepository(),
    snapshots: db !== undefined ? new KyselySnapshotRepository(db) : new InMemoryPricingSnapshotRepository(),
    observations: db !== undefined ? new KyselyRateObservationRepository(db) : new InMemoryRateObservationRepository(),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerPricingRoutes(app, pricingDeps);

  const documentsDeps: DocumentsRoutesDeps = {
    templates: db !== undefined ? new KyselyTemplateRepository(db) : new InMemoryDocumentTemplateRepository(),
    versions: db !== undefined ? new KyselyTemplateVersionRepository(db) : new InMemoryTemplateVersionRepository(),
    files: db !== undefined ? new KyselyFileRepository(db) : new InMemoryStoredFileRepository(),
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
    sellers: opts?.db !== undefined
      ? new KyselySellerProfileRepository(opts.db)
      : new InMemorySellerProfileRepository(),
    inquiries: opts?.db !== undefined
      ? new KyselyInquiryRepository(opts.db)
      : new InMemoryInquiryRepository(),
    favorites: opts?.db !== undefined
      ? new KyselyFavoriteRepository(opts.db)
      : new InMemoryFavoriteRepository(),
    moderation: opts?.db !== undefined
      ? new KyselyModerationRepository(opts.db)
      : new InMemoryModerationRepository(),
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
  const membershipRepository: MembershipRepository =
    opts?.membershipRepository ??
    (opts?.db !== undefined
      ? createKyselyMembershipRepository(opts.db)
      : new InMemoryMembershipRepository());

  const authorizationDeps: AuthorizationRoutesDeps = {
    approvals: opts?.db !== undefined
      ? new KyselyApprovalRepository(opts.db)
      : new InMemoryApprovalRepository(),
    rolePermissions: opts?.db !== undefined
      ? new KyselyRolePermissionRepository(opts.db)
      : new InMemoryRolePermissionRepository(),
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


  const complianceDeps: ComplianceRoutesDeps = {
    rulebookRepository: opts?.db !== undefined
      ? new KyselyRulebookRepository(opts.db)
      : new InMemoryRulebookRepository(),
    invoiceRepository: opts?.db !== undefined
      ? new KyselyComplianceInvoiceRepository(opts.db)
      : new InMemoryComplianceInvoiceRepository(),
    transactionRepository: keifiTransactionsForReport(
      new InMemoryPosTransactionRepository(),
    ),
    inventoryRepository: new InMemoryReportInventoryRepository(),
    ...complianceAdaptersFromProcessEnv(process.env),
    clock: systemClock,
    idGenerator: uuidGenerator,
  };
  registerComplianceRoutes(app, complianceDeps);

  registerOperationalRoutes(app, { catalogDeps, complianceDeps, ...(opts?.db !== undefined ? { db: opts.db } : {}) });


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
  registerOrganizationSuite(app, {
    organizationRepository,
    membershipRepository,
    billing: {
      planRepository: billingDeps.planRepository,
      subscriptionRepository: billingDeps.subscriptionRepository,
    },
    ...(opts?.db !== undefined ? { db: opts.db } : {}),
  });

}
