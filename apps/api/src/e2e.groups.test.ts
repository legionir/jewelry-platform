/** E2E 9 groups — end-to-end flows per bounded context (in-memory, inject). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerIdentityRoutes } from './contexts/identity/presentation/identity.routes.js';
import {
  InMemoryOtpRepository,
  InMemorySessionRepository,
  InMemoryUserRepository,
} from './contexts/identity/infrastructure/in-memory.repositories.js';
import { FakeSmsProvider } from './contexts/identity/infrastructure/sms-provider.js';
import { systemClock, uuidGenerator } from './contexts/identity/application/ports.js';
import { registerKeifiRoutes } from './contexts/keifi/presentation/keifi.routes.js';
import {
  InMemoryDeliveryRepository,
  InMemoryPosTransactionRepository,
  InMemoryRepairOrderRepository,
  InMemoryTradeRepository,
  InMemoryTradeTemplateRepository,
} from './contexts/keifi/infrastructure/in-memory.repositories.js';
import { keifiTransactionsForReport } from './contexts/compliance/infrastructure/keifi-pos-report.adapter.js';
import { registerProductionRoutes } from './contexts/production/presentation/production.routes.js';
import {
  FixedClock,
  InMemoryBomRepository,
  InMemoryFinishedGoodsReceiptRepository,
  InMemoryJobTicketRepository,
  InMemoryKarigarRepository,
  InMemoryMaterialTransactionRepository,
  InMemoryProductionAuditRepository,
  InMemoryProductionOrderRepository,
  InMemoryQcRepository,
  InMemoryRoutingRepository,
  InMemoryWorkOrderRepository,
  SequentialIdGenerator,
} from './contexts/production/infrastructure/in-memory.repositories.js';
import { registerSalesRoutes } from './contexts/sales/presentation/sales.routes.js';
import {
  InMemoryReturnRepository,
  InMemoryShipmentRepository,
} from './contexts/sales/infrastructure/in-memory.repositories.js';
import { registerComplianceRoutes } from './contexts/compliance/presentation/compliance.routes.js';
import {
  FixedClock as ComplianceClock,
  InMemoryInvoiceRepository as InMemoryComplianceInvoiceRepository,
  InMemoryReportInventoryRepository,
  InMemoryRulebookRepository,
  SequentialIdGenerator as ComplianceSeq,
} from './contexts/compliance/infrastructure/in-memory.repositories.js';
import { resolveComplianceAdapters } from './contexts/compliance/infrastructure/adapter-factory.js';
import { registerDiscoveryRoutes } from './contexts/consumer-discovery/presentation/discovery.routes.js';
import {
  InMemoryFavoriteRepository,
  InMemoryInquiryRepository,
  InMemoryModerationRepository,
  InMemorySellerProfileRepository,
} from './contexts/consumer-discovery/infrastructure/in-memory.repositories.js';
import { registerDocumentsRoutes } from './contexts/documents/presentation/documents.routes.js';
import {
  InMemoryDocumentTemplateRepository,
  InMemoryStoredFileRepository,
  InMemoryTemplateVersionRepository,
} from './contexts/documents/infrastructure/in-memory.repositories.js';
import { LocalFileService } from './contexts/documents/infrastructure/file-service.js';
import { registerPlatformAdminRoutes } from './contexts/platform-admin/presentation/platform-admin.routes.js';
import {
  InMemoryAdminAuditRepository,
  InMemoryProviderRepository,
  InMemorySupportRepository,
  InMemoryTenantRepository,
} from './contexts/platform-admin/infrastructure/in-memory.repositories.js';
import { registerOpsRoutes } from './contexts/ops/presentation/ops.routes.js';
import { createOpsDeps } from './contexts/ops/container.js';

const PHONE = '09121234567';
const sms = new FakeSmsProvider();

let identityApp: FastifyInstance;
let keifiApp: FastifyInstance;
let productionApp: FastifyInstance;
let salesApp: FastifyInstance;
let complianceApp: FastifyInstance;
let discoveryApp: FastifyInstance;
let documentsApp: FastifyInstance;
let opsApp: FastifyInstance;

function seq(prefix: string): { generate: () => string } {
  let n = 0;
  return { generate: () => prefix + '-' + (++n) };
}

beforeAll(async () => {
  identityApp = Fastify();
  registerErrorHandler(identityApp);
  registerIdentityRoutes(identityApp, {
    otpRepository: new InMemoryOtpRepository(),
    userRepository: new InMemoryUserRepository(),
    sessionRepository: new InMemorySessionRepository(),
    smsProvider: sms,
    clock: systemClock,
    idGenerator: uuidGenerator,
    otpSecret: 'e2e-groups-otp-pepper',
    jwtSecret: 'e2e-groups-jwt-secret-that-is-long-enough!!',
  });
  await identityApp.ready();
  sms.clear();

  keifiApp = Fastify();
  registerErrorHandler(keifiApp);
  registerKeifiRoutes(keifiApp, {
    templateRepository: new InMemoryTradeTemplateRepository(),
    tradeRepository: new InMemoryTradeRepository(),
    deliveryRepository: new InMemoryDeliveryRepository(),
    posTransactionRepository: new InMemoryPosTransactionRepository(),
    repairOrderRepository: new InMemoryRepairOrderRepository(),
    clock: new FixedClock(new Date('2026-01-01T00:00:00.000Z')),
    idGenerator: new SequentialIdGenerator('e2e-keifi'),
  });
  await keifiApp.ready();

  productionApp = Fastify();
  registerErrorHandler(productionApp);
  registerProductionRoutes(productionApp, {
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
    clock: new FixedClock(new Date('2026-01-01T00:00:00.000Z')),
    idGenerator: new SequentialIdGenerator('e2e-prod'),
  });
  await productionApp.ready();

  let salesN = 0;
  salesApp = Fastify();
  registerErrorHandler(salesApp);
  registerSalesRoutes(salesApp, {
    shipmentRepository: new InMemoryShipmentRepository(),
    returnRepository: new InMemoryReturnRepository(),
    clock: { now: () => new Date('2026-01-10T00:00:00.000Z') },
    idGenerator: { generate: () => 'e2e-sales-' + (++salesN) },
  });
  await salesApp.ready();

  const adapters = resolveComplianceAdapters({});
  complianceApp = Fastify();
  registerErrorHandler(complianceApp);
  registerComplianceRoutes(complianceApp, {
    rulebookRepository: new InMemoryRulebookRepository(),
    invoiceRepository: new InMemoryComplianceInvoiceRepository(),
    transactionRepository: keifiTransactionsForReport(new InMemoryPosTransactionRepository()),
    inventoryRepository: new InMemoryReportInventoryRepository(),
    smsPort: adapters.smsPort,
    paymentPort: adapters.paymentPort,
    taxPort: adapters.taxPort,
    ratePort: adapters.ratePort,
    clock: new ComplianceClock(new Date('2026-03-01T00:00:00.000Z')),
    idGenerator: new ComplianceSeq('e2e-rb'),
  });
  await complianceApp.ready();

  discoveryApp = Fastify();
  registerErrorHandler(discoveryApp);
  registerDiscoveryRoutes(discoveryApp, {
    sellers: new InMemorySellerProfileRepository(),
    inquiries: new InMemoryInquiryRepository(),
    favorites: new InMemoryFavoriteRepository(),
    moderation: new InMemoryModerationRepository(),
    clock: { now: () => new Date('2026-02-10T00:00:00.000Z') },
    idGenerator: seq('e2e-disc'),
  });
  await discoveryApp.ready();

  documentsApp = Fastify();
  registerErrorHandler(documentsApp);
  registerDocumentsRoutes(documentsApp, {
    templates: new InMemoryDocumentTemplateRepository(),
    versions: new InMemoryTemplateVersionRepository(),
    files: new InMemoryStoredFileRepository(),
    storage: new LocalFileService('e2e-groups-secret'),
    clock: { now: () => new Date('2026-02-10T00:00:00.000Z') },
    idGenerator: seq('e2e-doc'),
  });
  await documentsApp.ready();

  opsApp = Fastify();
  registerErrorHandler(opsApp);
  registerOpsRoutes(opsApp, createOpsDeps([]));
  await opsApp.ready();
});

afterAll(async () => {
  await identityApp.close();
  await keifiApp.close();
  await productionApp.close();
  await salesApp.close();
  await complianceApp.close();
  await discoveryApp.close();
  await documentsApp.close();
  await opsApp.close();
});

describe('e2e group 1 — identity otp', () => {
  it('request then verify issues tokens, wrong code is rejected', async () => {
    const req = await identityApp.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone: PHONE } });
    expect(req.statusCode).toBe(200);
    const code = sms.lastCode(PHONE);
    expect(code).toMatch(/^\d{6}$/);
    const bad = await identityApp.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone: PHONE, code: '000000' } });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.code).toBe('OTP_INVALID');
    const ok = await identityApp.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone: PHONE, code } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().accessToken.split('.').length).toBe(3);
    expect(typeof ok.json().refreshToken).toBe('string');
  });
});

describe('e2e group 2 — keifi trade template', () => {
  it('create, reject duplicate code, list', async () => {
    const h = { 'x-organization-id': 'org-e2e-keifi', 'x-user-id': 'user-e2e' };
    const created = await keifiApp.inject({
      method: 'POST', url: '/api/v1/keifi/trade-templates', headers: h,
      payload: { code: 'GOLD-9G', title: 'group2', fields: [{ name: 'batch_no', type: 'text', required: true }] },
    });
    expect(created.statusCode).toBe(201);
    const dup = await keifiApp.inject({
      method: 'POST', url: '/api/v1/keifi/trade-templates', headers: h,
      payload: { code: 'GOLD-9G', title: 'duplicate' },
    });
    expect(dup.statusCode).toBe(409);
    const list = await keifiApp.inject({ method: 'GET', url: '/api/v1/keifi/trade-templates', headers: h });
    expect(list.json().total).toBe(1);
  });
});

describe('e2e group 3 — production order', () => {
  it('create order and isolate by organization', async () => {
    const h = { 'x-organization-id': 'org-e2e-prod', 'x-actor-id': 'user-e2e' };
    const created = await productionApp.inject({
      method: 'POST', url: '/production-orders', headers: h,
      payload: { code: 'G9-ORDER', productId: 'ring-1', quantity: '2', requestedDate: '2026-01-10T00:00:00.000Z' },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().data.status).toBe('draft');
    const other = await productionApp.inject({ method: 'GET', url: '/production-orders', headers: { 'x-organization-id': 'org-other' } });
    expect(other.json()).toMatchObject({ data: [], total: 0 });
  });
});

describe('e2e group 4 — sales shipment', () => {
  it('shipment, mark shipped, partial return', async () => {
    const h = { 'x-organization-id': 'org-e2e-seller' };
    const created = await salesApp.inject({
      method: 'POST', url: '/sales/shipments', headers: h,
      payload: {
        buyerOrganizationId: 'org-e2e-buyer', salesOrderId: 'so-9g', sourcePurchaseOrderId: 'po-9g',
        code: 'SH-9G-1', lines: [{ lineId: 'l1', skuId: 'sku-1', orderedQuantity: '20', shippedQuantity: '12', unitPriceRial: '100' }],
      },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().data.totalRial).toBe('1200');
    const id = created.json().data.id as string;
    expect((await salesApp.inject({ method: 'POST', url: '/sales/shipments/' + id + '/transition', headers: h, payload: { to: 'shipped' } })).statusCode).toBe(200);
    const ret = await salesApp.inject({
      method: 'POST', url: '/sales/shipments/' + id + '/returns', headers: h,
      payload: { code: 'SR-9G-1', lines: [{ lineId: 'l1', quantity: '2' }], reason: 'group4' },
    });
    expect(ret.statusCode).toBe(201);
  });
});

describe('e2e group 5 — compliance rulebook versioning', () => {
  it('version, activate with effective date, list, active-at', async () => {
    const h = { 'x-organization-id': 'org-e2e-comp', 'x-user-id': 'user-e2e' };
    const v1 = await complianceApp.inject({
      method: 'POST', url: '/api/v1/compliance/rulebooks/versions', headers: h,
      payload: { code: 'VAT9', content: '{"rate":"0.09"}' },
    });
    expect(v1.statusCode).toBe(201);
    const id = v1.json().version.id as string;
    const act = await complianceApp.inject({
      method: 'POST', url: '/api/v1/compliance/rulebooks/versions/' + id + '/activate', headers: h,
      payload: { effective_from: '2026-03-10T00:00:00.000Z' },
    });
    expect(act.json().version.effective_from).toBe('2026-03-10T00:00:00.000Z');
    expect((await complianceApp.inject({ method: 'GET', url: '/api/v1/compliance/rulebooks/versions?code=VAT9', headers: h })).json().versions).toHaveLength(1);
    const before = await complianceApp.inject({ method: 'GET', url: '/api/v1/compliance/rulebooks/active?code=VAT9&at=2026-03-01T00:00:00.000Z', headers: h });
    expect(before.json().version).toBeNull();
    const after = await complianceApp.inject({ method: 'GET', url: '/api/v1/compliance/rulebooks/active?code=VAT9&at=2026-03-20T00:00:00.000Z', headers: h });
    expect(after.json().version.id).toBe(id);
  });
});

describe('e2e group 6 — consumer discovery', () => {
  it('publish, search, inquiry, answer', async () => {
    const put = await discoveryApp.inject({
      method: 'PUT', url: '/discovery/seller/profile', headers: { 'x-organization-id': 's9' },
      payload: { displayName: 'group6', city: 'تهران' },
    });
    expect(put.statusCode).toBe(200);
    expect((await discoveryApp.inject({ method: 'GET', url: '/discovery/sellers?city=تهران' })).json().total).toBe(1);
    const created = await discoveryApp.inject({
      method: 'POST', url: '/discovery/inquiries', headers: { 'x-consumer-key': 'user-9g' },
      payload: { sellerOrganizationId: 's9', message: 'price?', contact: '09120000000', consentGiven: true },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().data.id as string;
    const ans = await discoveryApp.inject({
      method: 'POST', url: '/discovery/inquiries/' + id + '/answer', headers: { 'x-organization-id': 's9' },
      payload: { message: 'answer9' },
    });
    expect(ans.json().withinSla).toBe(true);
  });
});

describe('e2e group 7 — documents', () => {
  it('template, version, upload, signed url, cross-tenant 404', async () => {
    const h = { 'x-organization-id': 'o9' };
    const t = await documentsApp.inject({ method: 'POST', url: '/documents/templates', headers: h, payload: { code: 'G9', name: 'group7' } });
    expect(t.statusCode).toBe(201);
    const templateId = t.json().data.id as string;
    const v = await documentsApp.inject({
      method: 'POST', url: '/documents/templates/' + templateId + '/versions', headers: h,
      payload: { schema: '{"title":"v1"}', effectiveFrom: '2026-01-01T00:00:00.000Z' },
    });
    expect(v.statusCode).toBe(201);
    const up = await documentsApp.inject({
      method: 'POST', url: '/documents/files', headers: h,
      payload: {
        ownerType: 'party', ownerId: 'p9', fileName: 'g9.pdf', mimeType: 'application/pdf',
        contentBase64: Buffer.from('group9-bytes', 'utf8').toString('base64'),
        templateId, idempotencyKey: 'g9-idem-1',
      },
    });
    expect(up.statusCode).toBe(201);
    const fileId = up.json().data.id as string;
    const u = await documentsApp.inject({ method: 'GET', url: '/documents/files/' + fileId + '/url?expiresIn=600', headers: h });
    expect(u.json().data.url.includes('signature=')).toBe(true);
    const other = await documentsApp.inject({ method: 'GET', url: '/documents/files/' + fileId, headers: { 'x-organization-id': 'o-other' } });
    expect(other.statusCode).toBe(404);
  });
});

describe('e2e group 8 — platform admin', () => {
  it('tenant lifecycle, support ticket, outbox replay', async () => {
    const store = new Map<string, { id: string; status: string; attempts: number }>();
    store.set('m9', { id: 'm9', status: 'failed', attempts: 1 });
    const app = Fastify();
    registerPlatformAdminRoutes(app, {
      tenants: new InMemoryTenantRepository(),
      support: new InMemorySupportRepository(),
      providers: new InMemoryProviderRepository(),
      audit: new InMemoryAdminAuditRepository(),
      outbox: {
        findById: async (id: string) => store.get(id) ?? null,
        requeue: async (id: string) => {
          const m = store.get(id);
          if (m === undefined) throw new Error('missing');
          const next = { id: m.id, status: 'pending', attempts: m.attempts + 1 };
          store.set(id, next);
          return next;
        },
      },
      probes: { rate: async () => ({ ok: true, latencyMs: 5, message: 'rate ok' }) },
      clock: { now: () => new Date('2026-02-10T00:00:00.000Z') },
      idGenerator: seq('e2e-adm'),
      platformKey: 'e2e-admin-key',
    });
    await app.ready();
    const h = { 'x-organization-id': 'platform', 'x-platform-key': 'e2e-admin-key' };
    expect((await app.inject({ method: 'POST', url: '/admin/tenants/sync', headers: h, payload: { organizationId: 'o9', name: 'Org 9' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/admin/tenants?status=active', headers: h })).json().total).toBe(1);
    const sus = await app.inject({ method: 'POST', url: '/admin/tenants/o9/suspend', headers: h, payload: { reason: 'group8 reason documented' } });
    expect(sus.json().data.status).toBe('suspended');
    const ticket = await app.inject({
      method: 'POST', url: '/admin/support/tickets', headers: { 'x-organization-id': 'o9' },
      payload: { subject: 'g8 subject', message: 'g8 message body for support' },
    });
    expect(ticket.statusCode).toBe(201);
    const replay = await app.inject({ method: 'POST', url: '/admin/outbox/replay', headers: h, payload: { ids: ['m9', 'ghost'] } });
    expect(replay.json().data[0].ok).toBe(true);
    expect(replay.json().data[1].error).toBe('NOT_FOUND');
    await app.close();
  });
});

describe('e2e group 9 — ops observability', () => {
  it('health, metrics, log write and read', async () => {
    const health = await opsApp.inject({ method: 'GET', url: '/ops/health' });
    expect(health.json().status).toBe('ok');
    const write = await opsApp.inject({
      method: 'POST', url: '/ops/logs', headers: { 'x-organization-id': 'org-e2e-ops' },
      payload: { level: 'info', message: 'group9 log', request_id: 'g9', context: {} },
    });
    expect(write.statusCode).toBe(201);
    const read = await opsApp.inject({ method: 'GET', url: '/ops/logs?limit=10', headers: { 'x-organization-id': 'org-e2e-ops' } });
    expect(read.json().count).toBeGreaterThanOrEqual(1);
    const metrics = await opsApp.inject({ method: 'GET', url: '/ops/metrics' });
    expect(Array.isArray(metrics.json().samples)).toBe(true);
  });
});
