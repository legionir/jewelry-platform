// UI/UX audit gate: 60 routes x 3 viewports = 180 checks.
// For every route (all six apps, built dist/) and viewport it asserts:
//   1. exactly one visible, non-empty <h1> per page (page identity, D-77)
//   2. no horizontal document overflow (mobile-safe layout, D-78)
//   3. every jip-select exposes an accessible name (aria-label / label)
//   4. on the mobile viewport every visible touch target is >= 44px (D-78)
// It also fails on uncaught page errors or console errors, and on any API
// request that is not covered by a realistic fixture.
//
// Usage:
//   node tools/check-ui.mjs                 # run the 180 checks (needs built dist)
//   node tools/check-ui.mjs --screenshots   # also write 120 screenshots + report
//   UI_DEBUG=1 node tools/check-ui.mjs      # log fixture misses / console output
import { createServer } from 'node:http';
import { existsSync, statSync, createReadStream, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { auditPage } from './ui-page-audit.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png', '.woff2': 'font/woff2' };

/** 60 leaf routes across the six apps. Sample params are deterministic so fixtures and screenshots are stable. */
export const ROUTES = [
  // consumer-web (9)
  { app: 'consumer-web', page: 'login', path: '/login' },
  { app: 'consumer-web', page: 'dashboard', path: '/dashboard' },
  { app: 'consumer-web', page: 'orders', path: '/orders' },
  { app: 'consumer-web', page: 'catalog', path: '/catalog' },
  { app: 'consumer-web', page: 'product-detail', path: '/catalog/sku-1' },
  { app: 'consumer-web', page: 'sellers', path: '/sellers' },
  { app: 'consumer-web', page: 'seller-detail', path: '/sellers/org-demo' },
  { app: 'consumer-web', page: 'inquiry', path: '/inquiry' },
  { app: 'consumer-web', page: 'favorites', path: '/favorites' },
  // keifi-web (6)
  { app: 'keifi-web', page: 'login', path: '/login' },
  { app: 'keifi-web', page: 'dashboard', path: '/dashboard' },
  { app: 'keifi-web', page: 'trade-templates', path: '/trade-templates' },
  { app: 'keifi-web', page: 'trades', path: '/trades' },
  { app: 'keifi-web', page: 'pos', path: '/pos' },
  { app: 'keifi-web', page: 'repairs', path: '/repairs' },
  // manufacturer-web (12)
  { app: 'manufacturer-web', page: 'login', path: '/login' },
  { app: 'manufacturer-web', page: 'dashboard', path: '/dashboard' },
  { app: 'manufacturer-web', page: 'production-orders', path: '/production-orders' },
  { app: 'manufacturer-web', page: 'production-order-new', path: '/production-orders/new' },
  { app: 'manufacturer-web', page: 'production-order-detail', path: '/production-orders/po-1' },
  { app: 'manufacturer-web', page: 'work-orders', path: '/work-orders' },
  { app: 'manufacturer-web', page: 'work-order-detail', path: '/work-orders/wo-1' },
  { app: 'manufacturer-web', page: 'job-tickets', path: '/job-tickets' },
  { app: 'manufacturer-web', page: 'job-ticket-detail', path: '/job-tickets/jt-1' },
  { app: 'manufacturer-web', page: 'karigars', path: '/karigars' },
  { app: 'manufacturer-web', page: 'karigar-new', path: '/karigars/new' },
  { app: 'manufacturer-web', page: 'karigar-detail', path: '/karigars/kar-1' },
  // platform-admin-web (13)
  { app: 'platform-admin-web', page: 'login', path: '/login' },
  { app: 'platform-admin-web', page: 'dashboard', path: '/dashboard' },
  { app: 'platform-admin-web', page: 'plans', path: '/plans' },
  { app: 'platform-admin-web', page: 'plan-new', path: '/plans/new' },
  { app: 'platform-admin-web', page: 'plan-edit', path: '/plans/plan-gold/edit' },
  { app: 'platform-admin-web', page: 'subscriptions', path: '/subscriptions' },
  { app: 'platform-admin-web', page: 'subscription-detail', path: '/subscriptions/org-demo' },
  { app: 'platform-admin-web', page: 'invoices', path: '/invoices' },
  { app: 'platform-admin-web', page: 'billing-reports', path: '/billing-reports' },
  { app: 'platform-admin-web', page: 'tenants', path: '/tenants' },
  { app: 'platform-admin-web', page: 'support', path: '/support' },
  { app: 'platform-admin-web', page: 'providers', path: '/providers' },
  { app: 'platform-admin-web', page: 'audit', path: '/audit' },
  // retailer-web (13)
  { app: 'retailer-web', page: 'login', path: '/login' },
  { app: 'retailer-web', page: 'dashboard', path: '/dashboard' },
  { app: 'retailer-web', page: 'pos', path: '/pos' },
  { app: 'retailer-web', page: 'refunds', path: '/refunds' },
  { app: 'retailer-web', page: 'repairs', path: '/repairs' },
  { app: 'retailer-web', page: 'custom-orders', path: '/custom-orders' },
  { app: 'retailer-web', page: 'purchases', path: '/purchases' },
  { app: 'retailer-web', page: 'catalog', path: '/catalog' },
  { app: 'retailer-web', page: 'products', path: '/products' },
  { app: 'retailer-web', page: 'product-new', path: '/products/new' },
  { app: 'retailer-web', page: 'brands', path: '/products/brands' },
  { app: 'retailer-web', page: 'product-detail', path: '/products/sku-1' },
  { app: 'retailer-web', page: 'finance', path: '/finance' },
  // wholesaler-web (7)
  { app: 'wholesaler-web', page: 'login', path: '/login' },
  { app: 'wholesaler-web', page: 'dashboard', path: '/dashboard' },
  { app: 'wholesaler-web', page: 'rfqs', path: '/rfqs' },
  { app: 'wholesaler-web', page: 'quotations', path: '/quotations' },
  { app: 'wholesaler-web', page: 'purchase-orders', path: '/purchase-orders' },
  { app: 'wholesaler-web', page: 'sales-orders', path: '/sales-orders' },
  { app: 'wholesaler-web', page: 'shipments', path: '/shipments' },
];

export const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];
export const SCREENSHOT_VIEWPORTS = ['desktop', 'mobile'];
export const TOUCH_TARGET_MIN_PX = 44;
// Expected palette comes from the single source of truth (tokens.css light theme).
const TOKENS_CSS = readFileSync(join(ROOT, 'packages/design-tokens/src/tokens.css'), 'utf8');
const lightToken = (name) => {
  const m = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`).exec(TOKENS_CSS);
  if (!m) throw new Error(`token --color-${name} missing`);
  return m[1].toLowerCase();
};
const EXPECTED_BODY_BG = lightToken('background');
export const APPS = ['consumer-web', 'keifi-web', 'manufacturer-web', 'platform-admin-web', 'retailer-web', 'wholesaler-web'];

// ---------------------------------------------------------------------------
// Realistic fixtures (Persian domain data matching the API envelopes)
// ---------------------------------------------------------------------------
const iso = (d) => new Date(Date.now() + d * 86400000).toISOString();
const dateOnly = (d) => iso(d).slice(0, 10);
const TOKEN = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: 'demo-user', org: 'org-demo' })).toString('base64url'), 'sig'].join('.');
export const STORAGE = {
  'jip.accessToken': TOKEN,
  'jip.refreshToken': TOKEN,
  'jip.orgId': 'org-demo',
  'jip.role': 'owner',
  'jip.platformKey': 'demo-platform-key',
  'jip.consumerKey': 'consumer-demo-0001',
};

const seller = { organizationId: 'org-demo', displayName: 'زرگران پارسیان', city: 'تهران', bio: 'سازنده و فروشنده زیورآلات طلا با ۲۰ سال سابقه.', capabilities: ['trade', 'repair', 'custom'], verified: true };
const seller2 = { organizationId: 'org-tehran-gold', displayName: 'طلا و جواهر کریمی', city: 'اصفهان', bio: 'عمده‌فروشی مصنوعات طلا', capabilities: ['trade'], verified: false };
const publicCatalog = [
  { sku: { id: 'sku-1', skuCode: 'SKU-1001', barcode: '6260001000012' }, design: { id: 'dsg-1', name: 'انگشتر طرح گل', defaultWeightG: '4.25', defaultFineness: 750 }, family: { id: 'fam-1', code: 'RING', name: 'انگشتر' }, brand: { id: 'brand-1', code: 'BR-1', name: 'زرین' }, category: { id: 'cat-1', code: 'CAT-1', name: 'انگشتر طلا' }, variants: [{ attributeKey: 'سایز', attributeValue: '54' }] },
  { sku: { id: 'sku-2', skuCode: 'SKU-1002', barcode: '6260001000029' }, design: { id: 'dsg-2', name: 'زنجیر کارتیه', defaultWeightG: '12.80', defaultFineness: 750 }, family: { id: 'fam-2', code: 'CHAIN', name: 'زنجیر' }, brand: { id: 'brand-1', code: 'BR-1', name: 'زرین' }, category: { id: 'cat-2', code: 'CAT-2', name: 'زنجیر طلا' }, variants: [{ attributeKey: 'طول', attributeValue: '45' }] },
  { sku: { id: 'sku-3', skuCode: 'SKU-1003', barcode: '6260001000036' }, design: { id: 'dsg-3', name: 'گوشواره میخی', defaultWeightG: '2.10', defaultFineness: 750 }, family: { id: 'fam-3', code: 'EARRING', name: 'گوشواره' }, brand: { id: 'brand-2', code: 'BR-2', name: 'نگین' }, category: { id: 'cat-3', code: 'CAT-3', name: 'گوشواره طلا' }, variants: [] },
];
const privateCatalog = publicCatalog.map((entry) => ({
  brand: entry.brand,
  category: entry.category,
  family: { id: entry.family.id, organizationId: 'org-demo', code: entry.family.code, name: entry.family.name, description: 'خانواده محصول', isActive: true, createdAt: iso(-90) },
  design: { id: entry.design.id, organizationId: 'org-demo', familyId: entry.family.id, code: 'DSG-' + entry.design.id.toUpperCase(), name: entry.design.name, description: 'طرح کلاسیک', defaultFineness: entry.design.defaultFineness, defaultWeightG: entry.design.defaultWeightG, isActive: true, createdAt: iso(-60) },
  sku: { id: entry.sku.id, organizationId: 'org-demo', designId: entry.design.id, categoryId: entry.category.id, skuCode: entry.sku.skuCode, barcode: entry.sku.barcode, description: 'مصنوعات طلای ۱۸ عیار', isActive: true, createdAt: iso(-30) },
  variants: entry.variants,
}));
const consumerOrders = [
  { id: 'co-1', number: 'ORD-1404-001', status: 'pending_payment', items: [{ skuId: 'sku-1', name: 'انگشتر طرح گل', unitPriceRial: '58000000', quantity: 1, lineTotalRial: '58000000' }], totalRial: '58000000', paymentMethod: null, paymentRef: null, paidAt: null, createdAt: iso(-1) },
  { id: 'co-2', number: 'ORD-1404-002', status: 'paid', items: [{ skuId: 'sku-2', name: 'زنجیر کارتیه', unitPriceRial: '148000000', quantity: 1, lineTotalRial: '148000000' }], totalRial: '148000000', paymentMethod: 'gateway', paymentRef: 'PAY-77881', paidAt: iso(-3), createdAt: iso(-4) },
];
const favorites = [
  { id: 'fav-1', kind: 'seller', refId: 'org-demo', createdAt: iso(-5) },
  { id: 'fav-2', kind: 'sku', refId: 'sku-2', createdAt: iso(-2) },
];
const inquiries = [
  { id: 'inq-1', sellerOrganizationId: 'org-demo', consumerKey: 'consumer-demo-0001', listingRef: 'sku-1', message: 'سلام، این انگشتر در سایز ۵۶ موجود است؟', contact: '09121234567', status: 'open', createdAt: iso(-2), dueAt: iso(1), answeredAt: null, answerMessage: null, closedAt: null },
];

const tradeTemplates = [
  { id: 'tpl-1', code: 'TPL-GOLD', title: 'قالب معامله طلای آب‌شده', active: true },
  { id: 'tpl-2', code: 'TPL-BAR', title: 'قالب خرید شمش', active: true },
];
const trades = [
  { id: 'trade-1', templateId: 'tpl-1', title: 'خرید طلای آب‌شده', status: 'confirmed', declaredWeightG: '50.00', declaredFineness: 750 },
  { id: 'trade-2', templateId: 'tpl-2', title: 'خرید شمش ۱۰۰ گرمی', status: 'pending', declaredWeightG: '100.00', declaredFineness: 995 },
];
const posTx = [
  { id: 'pos-1', type: 'sale', totalAmount: '120000000', rateSnapshot: '42000000', status: 'completed' },
  { id: 'pos-2', type: 'sale', totalAmount: '48500000', rateSnapshot: '41800000', status: 'completed' },
];
const repairOrders = [
  { id: 'rep-1', kind: 'repair', title: 'تعمیر گردنبند', status: 'received', customer_id: 'cust-1', weight_g: '8.50', fineness: 750 },
  { id: 'rep-2', kind: 'custom', title: 'سفارش انگشتر نامزدی', status: 'in_progress', customer_id: 'cust-2', weight_g: '5.20', fineness: 750 },
];

const productionOrders = [
  { id: 'po-1', organizationId: 'org-demo', code: 'PO-1404-001', productId: 'sku-1', quantity: '120', status: 'released', requestedDate: iso(3), promisedDate: iso(10), priority: 'normal', notes: 'تحویل به فروشگاه مرکزی', bomVersionId: null, routingVersionId: null, releasedAt: iso(-1), closedAt: null, createdAt: iso(-2), updatedAt: iso(-1) },
  { id: 'po-2', organizationId: 'org-demo', code: 'PO-1404-002', productId: 'sku-2', quantity: '60', status: 'in_progress', requestedDate: iso(7), promisedDate: iso(14), priority: 'high', notes: null, bomVersionId: null, routingVersionId: null, releasedAt: iso(-2), closedAt: null, createdAt: iso(-4), updatedAt: iso(-1) },
];
const karigars = [
  { id: 'kar-1', organizationId: 'org-demo', code: 'KR-001', name: 'استاد رضا محمدی', type: 'karigar', phone: '09121234567', skills: ['casting', 'setting'], rates: [{ operationType: 'casting', amount: '850000', unit: 'g', effectiveFrom: iso(-30), validTo: null }], active: true, createdAt: iso(-60), updatedAt: iso(-5) },
  { id: 'kar-2', organizationId: 'org-demo', code: 'KR-002', name: 'استاد حسین قاسمی', type: 'contractor', phone: '09351112233', skills: ['polishing', 'plating'], rates: [], active: true, createdAt: iso(-45), updatedAt: iso(-3) },
];
const workOrders = [
  { id: 'wo-1', organizationId: 'org-demo', code: 'WO-1404-001', productionOrderId: 'po-1', status: 'in_progress', operations: [{ sequence: 1, operationType: 'casting', workCenterId: 'wc-1', standardMinutes: '45', setupMinutes: '10', status: 'completed', assignedKarigarId: 'kar-1', startedAt: iso(-1), completedAt: iso(-1) }, { sequence: 2, operationType: 'setting', workCenterId: 'wc-2', standardMinutes: '30', setupMinutes: '5', status: 'in_progress', assignedKarigarId: 'kar-1', startedAt: iso(0), completedAt: null }], createdAt: iso(-2), updatedAt: iso(-1), cancelReason: null },
];
const jobTickets = [
  { id: 'jt-1', organizationId: 'org-demo', code: 'JT-1404-001', workOrderId: 'wo-1', productionOrderId: 'po-1', karigarId: 'kar-1', status: 'open', lines: [{ lineId: 'line-1', materialId: 'mat-1', description: 'مفتول طلا ۱۸ عیار', issuedQuantity: '25.50', returnedQuantity: '0', issuedAt: iso(-1), returnedAt: null }], createdAt: iso(-1), updatedAt: iso(0), closedAt: null, closeReason: null, cancelReason: null },
];

const plans = [
  { id: 'plan-gold', code: 'GOLD', name: 'پلن طلایی', priceRial: 49000000, billingCycle: 'monthly', trialDays: 14, isActive: true, features: ['فروش نامحدود', 'پشتیبانی اختصاصی'], limits: { maxUsers: 10, maxLocations: 3, maxSkus: 5000, maxMonthlyOrders: 2000 }, createdAt: iso(-90), updatedAt: iso(-10) },
  { id: 'plan-silver', code: 'SILVER', name: 'پلن نقره‌ای', priceRial: 25000000, billingCycle: 'monthly', trialDays: 7, isActive: true, features: ['فروش پایه'], limits: { maxUsers: 3, maxLocations: 1, maxSkus: 1000, maxMonthlyOrders: 500 }, createdAt: iso(-90), updatedAt: iso(-10) },
];
const subscription = { id: 'sub-1', organizationId: 'org-demo', planId: 'plan-gold', planName: 'پلن طلایی', status: 'active', startedAt: iso(-40), currentPeriodStart: iso(-10), currentPeriodEnd: iso(20), trialEndsAt: null, graceEndsAt: null, canceledAt: null, suspendedAt: null, cancelAtPeriodEnd: false, priceRial: 49000000, billingCycle: 'monthly', createdAt: iso(-40), updatedAt: iso(-10) };
const invoices = [
  { id: 'inv-1', organizationId: 'org-demo', subscriptionId: 'sub-1', number: 'INV-1404-001', amountRial: 49000000, status: 'paid', issuedAt: iso(-10), dueAt: iso(-3), paidAt: iso(-8), paymentId: 'pay-1', createdAt: iso(-10), updatedAt: iso(-8) },
  { id: 'inv-2', organizationId: 'org-demo', subscriptionId: 'sub-1', number: 'INV-1404-002', amountRial: 49000000, status: 'issued', issuedAt: iso(0), dueAt: iso(7), paidAt: null, paymentId: null, createdAt: iso(0), updatedAt: iso(0) },
];
const revenue = { from: dateOnly(-30), to: dateOnly(0), mrrRial: 480000000, arrRial: 5760000000, collectedRial: 412000000, outstandingRial: 68000000, overdueCount: 3, counts: { active: 34, trial: 5, pastDue: 2, grace: 4, suspended: 1, canceled: 3, expired: 6 } };
const tenants = [
  { organizationId: 'org-demo', name: 'زرگران پارسیان', planCode: 'GOLD', status: 'active', suspendReason: null },
  { organizationId: 'org-tehran-gold', name: 'طلا و جواهر کریمی', planCode: 'SILVER', status: 'suspended', suspendReason: 'بدهی معوق' },
];
const tickets = [
  { id: 'tkt-1', organizationId: 'org-demo', subject: 'مشکل ورود به پنل', message: 'کد تأیید دریافت نمی‌شود.', priority: 'high', status: 'open', assignee: null, resolution: null, createdAt: iso(-1), updatedAt: iso(-1) },
  { id: 'tkt-2', organizationId: 'org-tehran-gold', subject: 'درخواست فاکتور رسمی', message: 'برای پرداخت اخیر فاکتور رسمی نیاز دارم.', priority: 'normal', status: 'resolved', assignee: 'اپراتور ۱', resolution: 'فاکتور صادر و ارسال شد.', createdAt: iso(-3), updatedAt: iso(-2) },
];
const providers = [
  { kind: 'sms', status: 'healthy', latencyMs: 180, message: null, mode: 'live' },
  { kind: 'payment', status: 'healthy', latencyMs: 240, message: null, mode: 'live' },
  { kind: 'storage', status: 'degraded', latencyMs: 900, message: 'تأخیر در ذخیره‌سازی ابری', mode: 'live' },
];
const auditLog = [
  { id: 'aud-1', at: iso(0), actorOrg: 'org-demo', action: 'tenant.suspended', target: 'org-tehran-gold', detail: 'بدهی معوق' },
  { id: 'aud-2', at: iso(-1), actorOrg: 'org-demo', action: 'plan.created', target: 'plan-gold', detail: 'پلن طلایی' },
];

const retailerPurchases = [
  { id: 'rpo-1', code: 'PO-1404-010', status: 'submitted', supplierOrganizationId: 'org-tehran-gold', lines: [{ skuId: 'sku-1', quantity: '10', unitPriceRial: '42000000' }] },
  { id: 'rpo-2', code: 'PO-1404-011', status: 'draft', supplierOrganizationId: 'org-demo', lines: [{ skuId: 'sku-2', quantity: '5', unitPriceRial: '118000000' }] },
];
const brands = [{ id: 'brand-1', organizationId: 'org-demo', code: 'BR-1', name: 'زرین', description: 'برند اصلی', isActive: true, createdAt: iso(-120) }, { id: 'brand-2', organizationId: 'org-demo', code: 'BR-2', name: 'نگین', description: 'برند نگین', isActive: true, createdAt: iso(-100) }];
const categories = [{ id: 'cat-1', organizationId: 'org-demo', brandId: 'brand-1', code: 'CAT-1', name: 'انگشتر طلا', description: 'انگشتر', isActive: true, createdAt: iso(-100) }, { id: 'cat-2', organizationId: 'org-demo', brandId: 'brand-1', code: 'CAT-2', name: 'زنجیر طلا', description: 'زنجیر', isActive: true, createdAt: iso(-100) }];
const families = [{ id: 'fam-1', organizationId: 'org-demo', code: 'RING', name: 'انگشتر', description: 'خانواده انگشتر', isActive: true, createdAt: iso(-80) }, { id: 'fam-2', organizationId: 'org-demo', code: 'CHAIN', name: 'زنجیر', description: 'خانواده زنجیر', isActive: true, createdAt: iso(-80) }];
const designs = privateCatalog.map((p) => p.design);
const skus = privateCatalog.map((p) => p.sku);
const compliance = { id: 'cmp-1', organizationId: 'org-demo', skuId: 'sku-1', manufacturerCode: 'MFG-001', standardMark: 'استاندارد ۱۸ عیار', assayReference: 'ASSAY-1404-11', certificateDocumentId: null, verifiedSource: 'آزمایشگاه مرکزی', verifiedAt: iso(-20), status: 'verified' };
const listings = [{ id: 'lst-1', organizationId: 'org-demo', skuId: 'sku-1', visibility: 'public', publishedAt: iso(-15), unpublishedAt: null, publicDescription: 'انگشتر طلای ۱۸ عیار طرح گل', displayPriceSnapshotId: 'prc-1', consentGivenBy: 'demo-user', consentGivenAt: iso(-15) }];
const publicImages = [{ id: 'img-1', fileName: 'ring-1.svg', mimeType: 'image/svg+xml', sizeBytes: 420, contentUrl: '/documents/files/img-1/content' }];

const rfqs = [
  { id: 'rfq-1', code: 'RFQ-1404-001', status: 'submitted', sourceOrganizationId: 'org-demo', lines: [{ skuId: 'sku-1', quantity: '20' }] },
  { id: 'rfq-2', code: 'RFQ-1404-002', status: 'draft', sourceOrganizationId: 'org-demo', lines: [{ skuId: 'sku-2', quantity: '5' }] },
];
const quotations = [
  { id: 'q-1', code: 'QT-1404-001', status: 'issued', rfqId: 'rfq-1', lines: [{ skuId: 'sku-1', quantity: '20', unitPriceRial: '42500000' }] },
  { id: 'q-2', code: 'QT-1404-002', status: 'accepted', rfqId: 'rfq-2', lines: [{ skuId: 'sku-2', quantity: '5', unitPriceRial: '119000000' }] },
];
const salesOrders = [{ id: 'so-1', code: 'SO-1404-001', status: 'processing', sourcePurchaseOrderId: 'wpo-1', buyerOrganizationId: 'org-tehran-gold' }];
const shipments = [{ id: 'shp-1', code: 'SHP-1404-001', status: 'in_transit', salesOrderId: 'so-1' }];
const changeRequests = [{ id: 'cr-1', status: 'pending', purchaseOrderId: 'wpo-1', reason: 'تغییر تعداد اقلام' }];

const ok = (body) => ({ status: 200, body });
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#f3e8c8"/><circle cx="100" cy="100" r="56" fill="none" stroke="#b8860b" stroke-width="10"/></svg>';

/**
 * Resolve a realistic fixture for an API request. Returns {status, body} or null when unmatched.
 * Shapes mirror the real envelopes: {items,total}, {data}, {data:{items,total}}, {data:[…],total}.
 */
export function resolveFixture(method, pathname) {
  const m = method.toUpperCase();
  const p = pathname.replace(/\/+$/, '') || '/';
  if (m !== 'GET') return null;
  if (p === '/content') return { status: 200, body: svg, raw: true, contentType: 'image/svg+xml' };
  // Subscription snapshot (subscription banner in every app + billing detail)
  if (m === 'GET' && /^\/organizations\/[^/]+\/subscription$/.test(p)) return ok(subscription);
  // consumer + retailer public catalog
  if (p === '/catalog/public') return ok({ items: publicCatalog, total: publicCatalog.length });
  if (/^\/documents\/public\/catalog\/[^/]+\/files$/.test(p)) return ok({ data: publicImages });
  if (/^\/documents\/files\/[^/]+\/content$/.test(p)) return { status: 200, body: svg, raw: true, contentType: 'image/svg+xml' };
  if (p === '/documents/files') return ok({ data: [], total: 0 });
  // consumer discovery + orders
  if (p === '/discovery/sellers') return ok({ data: [seller, seller2], total: 2 });
  if (/^\/discovery\/sellers\/[^/]+$/.test(p)) return ok({ data: seller });
  if (p === '/discovery/favorites') return ok({ data: favorites, total: favorites.length });
  if (p === '/discovery/inquiries') return ok({ data: inquiries, total: inquiries.length });
  if (p === '/consumer-orders') return ok({ data: consumerOrders });
  // keifi POS / repairs (keifi-web, retailer-web, finance)
  if (p === '/api/v1/keifi/trade-templates') return ok({ items: tradeTemplates, total: tradeTemplates.length });
  if (p === '/api/v1/keifi/trades') return ok({ items: trades, total: trades.length });
  if (p === '/api/v1/keifi/pos/transactions') return ok({ items: posTx, total: posTx.length });
  if (p === '/api/v1/keifi/repair-orders') return ok({ items: repairOrders, total: repairOrders.length });
  // manufacturer production
  if (p === '/production-orders') return ok({ data: productionOrders, total: productionOrders.length });
  if (/^\/production-orders\/[^/]+$/.test(p)) { const item = productionOrders.find((o) => p.endsWith('/' + o.id)); return item ? ok({ data: item }) : ok({ data: productionOrders[0] }); }
  if (p === '/karigars') return ok({ data: { items: karigars, total: karigars.length } });
  if (/^\/karigars\/[^/]+$/.test(p)) { const item = karigars.find((o) => p.endsWith('/' + o.id)); return item ? ok({ data: item }) : ok({ data: karigars[0] }); }
  if (p === '/work-orders') return ok({ data: { items: workOrders, total: workOrders.length } });
  if (/^\/work-orders\/[^/]+$/.test(p)) { const item = workOrders.find((o) => p.endsWith('/' + o.id)); return item ? ok({ data: item }) : ok({ data: workOrders[0] }); }
  if (p === '/job-tickets') return ok({ data: { items: jobTickets, total: jobTickets.length } });
  if (/^\/job-tickets\/[^/]+$/.test(p)) { const item = jobTickets.find((o) => p.endsWith('/' + o.id)); return item ? ok({ data: item }) : ok({ data: jobTickets[0] }); }
  // platform admin
  if (p === '/admin/tenants') return ok({ data: tenants, total: tenants.length });
  if (/^\/admin\/tenants\/[^/]+$/.test(p)) { const item = tenants.find((o) => p.endsWith('/' + o.organizationId)); return item ? ok({ data: item }) : ok({ data: tenants[0] }); }
  if (p === '/admin/support/tickets') return ok({ data: tickets, total: tickets.length });
  if (p === '/admin/providers') return ok({ data: providers });
  if (p === '/admin/audit') return ok({ data: auditLog, total: auditLog.length });
  if (p === '/plans') return ok(plans);
  if (/^\/plans\/[^/]+$/.test(p)) { const item = plans.find((o) => p.endsWith('/' + o.id)); return item ? ok(item) : ok(plans[0]); }
  if (p === '/invoices') return ok(invoices);
  if (/^\/invoices\/[^/]+$/.test(p)) { const item = invoices.find((o) => p.endsWith('/' + o.id)); return item ? ok(item) : ok(invoices[0]); }
  if (p === '/billing/revenue') return ok(revenue);
  // retailer private catalog + procurement
  if (p === '/catalog/private') return ok({ items: privateCatalog });
  if (p === '/catalog/brands') return ok({ items: brands, total: brands.length });
  if (p === '/catalog/categories') return ok({ items: categories, total: categories.length });
  if (p === '/catalog/families') return ok({ items: families, total: families.length });
  if (p === '/catalog/designs') return ok({ items: designs, total: designs.length });
  if (p === '/catalog/skus') return ok({ items: skus, total: skus.length });
  if (/^\/catalog\/skus\/[^/]+\/variants$/.test(p)) return ok({ items: [], total: 0 });
  if (/^\/catalog\/skus\/[^/]+\/compliance$/.test(p)) return ok({ data: compliance });
  if (p === '/catalog/listings') return ok({ data: listings, total: listings.length });
  if (p === '/purchase-orders') return ok({ data: retailerPurchases, total: retailerPurchases.length });
  if (p === '/rfqs') return ok({ data: rfqs, total: rfqs.length });
  if (p === '/quotations') return ok({ data: quotations, total: quotations.length });
  if (p === '/sales-orders') return ok({ data: salesOrders, total: salesOrders.length });
  if (p === '/sales/shipments') return ok({ data: shipments, total: shipments.length });
  if (p === '/change-requests') return ok({ data: changeRequests, total: changeRequests.length });
  if (p === '/catalog/designs' || p === '/catalog/families') return ok({ items: designs, total: designs.length });
  return null;
}

// ---------------------------------------------------------------------------
// Static file server for a built app
// ---------------------------------------------------------------------------
function serve(app) {
  const dir = join(ROOT, 'apps', app, 'dist', app, 'browser');
  if (!existsSync(join(dir, 'index.html'))) throw new Error(`missing build for ${app}: run ng build in apps/${app}`);
  return new Promise((res) => {
    const s = createServer((req, r) => {
      const p = decodeURIComponent((req.url || '/').split('?')[0]);
      let f = join(dir, p === '/' ? 'index.html' : p.slice(1));
      if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) f = join(dir, 'index.html');
      r.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' });
      createReadStream(f).pipe(r);
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}

// ---------------------------------------------------------------------------
// In-page audit (runs inside the browser)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------
// CI installs Playwright's own Chromium; local Windows machines may only have
// Chrome/Edge, so fall back to CHROMIUM_PATH or a system browser binary.
function findChromiumFallback() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const candidates = [
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

async function main() {
  const args = process.argv.slice(2);
  const wantScreenshots = args.includes('--screenshots');
  const debug = process.env.UI_DEBUG === '1';
  const onlyApp = args.find((a) => a.startsWith('--app='))?.slice(6);
  const routes = onlyApp ? ROUTES.filter((r) => r.app === onlyApp) : ROUTES;
  if (ROUTES.length !== 60) throw new Error(`expected 60 routes, got ${ROUTES.length}`);

  let browser;
  try {
    browser = await chromium.launch();
  } catch (err) {
    const fallback = findChromiumFallback();
    if (!fallback) throw err;
    browser = await chromium.launch({ executablePath: fallback, args: ['--no-sandbox'] });
  }
  const servers = new Map();
  for (const app of new Set(routes.map((r) => r.app))) servers.set(app, await serve(app));

  const results = [];
  let failed = 0;
  let total = 0;
  const shotDir = join(ROOT, 'docs/audit/ui-screenshots');
  if (wantScreenshots && !onlyApp) rmSync(shotDir, { recursive: true, force: true });

  for (const app of [...new Set(routes.map((r) => r.app))]) {
    const server = servers.get(app);
    const port = server.address().port;
    for (const viewport of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, locale: 'fa-IR', deviceScaleFactor: 1 });
      await ctx.addInitScript((storage) => {
        for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
      }, STORAGE);
      const page = await ctx.newPage();
      const pageErrors = [];
      const consoleErrors = [];
      const misses = new Set();
      page.on('pageerror', (e) => pageErrors.push(String(e.message ?? e)));
      page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
      await page.route('**/*', (route) => {
        const req = route.request();
        const rt = req.resourceType();
        const url = new URL(req.url());
        const sameOrigin = url.origin === `http://127.0.0.1:${port}`;
        // Static assets (favicon, fonts, images with an extension) are served from dist and never fixture-backed.
        const isAssetPath = url.pathname.startsWith('/assets/') || /\.(svg|ico|png|jpe?g|webp|woff2?)$/i.test(url.pathname);
        const isStatic = ['document', 'script', 'stylesheet', 'font', 'manifest', 'media'].includes(rt) || !sameOrigin || isAssetPath;
        if (isStatic) return route.continue();
        // Images can be API-backed (e.g. /documents/files/:id/content with no extension): try fixtures first.
        const fixture = resolveFixture(req.method(), url.pathname);
        if (fixture === null) {
          if (rt === 'image') return route.continue();
          misses.add(`${req.method()} ${url.pathname}`);
          return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'no fixture' }) });
        }
        if (fixture.raw) return route.fulfill({ status: fixture.status, contentType: fixture.contentType, body: fixture.body });
        return route.fulfill({ status: fixture.status, contentType: 'application/json', body: JSON.stringify(fixture.body) });
      });

      for (const r of routes.filter((x) => x.app === app)) {
        total++;
        pageErrors.length = 0; consoleErrors.length = 0; misses.clear();
        const base = `http://127.0.0.1:${port}${r.path}`;
        await page.goto(base, { waitUntil: 'domcontentloaded' });
        // Wait until Angular rendered the page header (h1) or the app settled.
        await page.waitForFunction(() => document.querySelectorAll('h1').length > 0 || document.querySelectorAll('app-root *').length > 5, null, { timeout: 8000 }).catch(() => {});
        await page.waitForLoadState('networkidle').catch(() => {});
        await page.waitForTimeout(250);

        const res = await page.evaluate(auditPage, TOUCH_TARGET_MIN_PX);
        const problems = [];
        if (res.h1Count !== 1) problems.push(`h1 count=${res.h1Count} (${JSON.stringify(res.h1All)})`);
        if (res.h1Count === 1 && res.h1Text.length === 0) problems.push('h1 is empty');
        if (res.scrollWidth > res.innerWidth + 1) problems.push(`horizontal overflow scrollWidth=${res.scrollWidth} > innerWidth=${res.innerWidth}`);
        if (res.unnamedSelects.length > 0) problems.push(`selects without accessible name: ${res.unnamedSelects.join(' | ')}`);
        if (viewport.width <= 480 && res.smallTargets.length > 0) problems.push(`touch targets < ${TOUCH_TARGET_MIN_PX}px: ${res.smallTargets.join(' | ')}`);
        if (misses.size > 0) problems.push(`uncovered API requests: ${[...misses].join(', ')}`);
        if (pageErrors.length > 0) problems.push(`page errors: ${pageErrors.join(' | ')}`);
        if (consoleErrors.length > 0) problems.push(`console errors: ${consoleErrors.join(' | ')}`);
        const v = res.visual;
        if (v.contrastFailCount > 0) problems.push(`WCAG AA contrast failures (${v.contrastFailCount}): ${v.contrastFails.slice(0, 4).join(' | ')}`);
        if (v.tinyText.length > 0) problems.push(`text below 12px: ${v.tinyText.join(' | ')}`);
        // مرجع Stitch کارت ورود، تیتر را headline-md (۲۴px) می‌گیرد؛ بقیهٔ صفحات دسکتاپ حداقل ۲۸px.
        const minH1 = viewport.width <= 480 ? 22 : (r.page === 'login' ? 24 : 28);
        if (v.h1FontSize < minH1) problems.push(`h1 font-size too small: ${v.h1FontSize}px (min ${minH1})`);
        if (v.bodyBg !== EXPECTED_BODY_BG) problems.push(`body background ${v.bodyBg} != token background ${EXPECTED_BODY_BG}`);
        if (v.fontsStatus !== 'loaded') problems.push(`fonts.status=${v.fontsStatus}`);

        const okRun = problems.length === 0;
        if (!okRun) failed++;
        const status = okRun ? 'ok  ' : 'FAIL';
        console.log(`${status} ${app}/${r.page} @${viewport.name}(${viewport.width}px) h1=${res.h1Count} select=${res.selectCount} sw=${res.scrollWidth}/${res.innerWidth} h1px=${v.h1FontSize} cr=${v.contrastFailCount}/${v.contrastChecked}${okRun ? '' : '\n      - ' + problems.join('\n      - ')}`);

        if (debug) {
          const text = await page.evaluate(() => document.querySelector('.shell-main, main, app-root')?.innerText ?? '');
          console.log('      text: ' + text.replace(/\s+/g, ' ').slice(0, 240));
        }
        if (wantScreenshots && SCREENSHOT_VIEWPORTS.includes(viewport.name) && (!onlyApp || onlyApp === app)) {
          const dir = join(shotDir, app, viewport.name);
          mkdirSync(dir, { recursive: true });
          await page.screenshot({ path: join(dir, `${r.page}.png`), fullPage: true });
        }
        results.push({
          app, page: r.page, route: r.path, viewport: viewport.name, width: viewport.width, height: viewport.height,
          ok: okRun, problems,
          h1Count: res.h1Count, h1: res.h1Text, selectCount: res.selectCount,
          visual: { bodyBg: v.bodyBg, h1FontSize: v.h1FontSize, cards: v.cards, tables: v.tables, contrastChecked: v.contrastChecked, contrastFailCount: v.contrastFailCount, minTextSize: v.minTextSize, fontsStatus: v.fontsStatus },
          scrollWidth: res.scrollWidth, innerWidth: res.innerWidth,
          screenshot: wantScreenshots && SCREENSHOT_VIEWPORTS.includes(viewport.name) ? `docs/audit/ui-screenshots/${app}/${viewport.name}/${r.page}.png` : undefined,
        });
      }
      await ctx.close();
    }
  }
  await browser.close();
  for (const s of servers.values()) s.close();

  if (wantScreenshots && !onlyApp) {
    const checked = results.filter((x) => x.ok).length;
    const shots = results.filter((x) => x.screenshot !== undefined);
    const report = {
      generatedAt: new Date().toISOString(),
      tool: 'tools/check-ui.mjs',
      routeCount: ROUTES.length,
      viewports: VIEWPORTS.map((v) => `${v.name}:${v.width}x${v.height}`),
      checks: { total: results.length, passed: checked, failed: results.length - checked },
      screenshotCount: shots.length,
      visual: {
        expectedBodyBackground: EXPECTED_BODY_BG,
        palette: Object.fromEntries(['background', 'surface', 'primary', 'primary-container', 'on-surface', 'on-surface-muted', 'danger', 'success', 'warning', 'info'].map((k) => [k, lightToken(k)])),
        contrastChecks: results.reduce((n, x) => n + (x.visual?.contrastChecked ?? 0), 0),
        contrastFailures: results.reduce((n, x) => n + (x.visual?.contrastFailCount ?? 0), 0),
      },
      screenshots: shots.map((s) => ({ app: s.app, page: s.page, route: s.route, viewport: s.viewport, path: s.screenshot, ok: s.ok, h1: s.h1 })),
      results,
    };
    writeFileSync(join(ROOT, 'docs/audit/ui-audit-report.json'), JSON.stringify(report) + '\n');
    writeFileSync(join(shotDir, 'README.md'), [
      '# اسکرین‌شات‌های ممیزی UI/UX',
      '',
      'این پوشه ۱۲۰ اسکرین‌شات واقعی از ۶۰ مسیر شش اپ (RTL) را نگه می‌دارد: هر مسیر یک بار در دسکتاپ (۱۴۴۰×۹۰۰) و یک بار در موبایل (۳۹۰×۸۴۴).',
      '',
      '## ساختار',
      '',
      '- `docs/audit/ui-screenshots/<app>/desktop/<page>.png`',
      '- `docs/audit/ui-screenshots/<app>/mobile/<page>.png`',
      '- گزارش کامل ۱۸۰ بررسی (۶۰ مسیر × ۳ ویوپورت) در `docs/audit/ui-audit-report.json`',
      '',
      '## بازتولید',
      '',
      '```bash',
      '# ساخت هر شش اپ (خروجی apps/<app>/dist/<app>/browser)',
      'node tools/check-ui.mjs --screenshots',
      '```',
      '',
      'اسکرین‌شات‌ها روی داده‌های نمونهٔ واقع‌گرایانه (فیکسچرهای همان شکل پاسخ API) و با نشست احراز هویت‌شده گرفته می‌شوند؛ هیچ درخواست شبکه‌ای به بیرون ارسال نمی‌شود.',
      '',
      `تعداد اسکرین‌شات در این اجرا: ${shots.length} — زمان تولید: ${report.generatedAt}`,
      '',
    ].join('\n'));
  }

  const passed = total - failed;
  console.log(`check:ui ${passed}/${total} ${failed === 0 ? 'passed' : 'FAILED'}`);
  if (failed > 0 || total !== routes.length * VIEWPORTS.length) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
