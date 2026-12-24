/**
 * قرارداد صفحه‌بندی (۲.۴): همهٔ endpointهای فهرست باید total/hasMore/limit/offset
 * را برگردانند و در نبود limit/offset با کلاینت قدیمی سازگار بمانند:
 * کل فهرست، limit=null، offset=0، hasMore=false.
 *
 * تست از مسیر واقعی HTTP (buildApp) روی هر endpoint اجرا می‌شود؛ برای هر endpoint
 * حداقل دو آیتم ساخته می‌شود تا hasMore/برش/صفحهٔ آخر واقعاً آزموده شود.
 */

import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { sliceList } from './common-api/pagination.js';
import type { Env } from './env.js';

const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 3000,
  LOG_LEVEL: 'info',
  DATABASE_URL: 'postgres://user:pass@localhost:5432/jip',
  REDIS_URL: 'redis://localhost:6379',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY: 'minioadmin',
  S3_SECRET_KEY: 'minioadmin',
  S3_BUCKET: 'jip-dev',
  S3_FORCE_PATH_STYLE: true,
  JWT_SECRET: 'test-secret-that-is-at-least-32-chars-long!!',
  OTP_SECRET: 'test-otp-secret-that-is-at-least-32-chars!!',
  CORS_ORIGINS: ['http://localhost:4200'],
};

type App = Awaited<ReturnType<typeof buildApp>>;
type Headers = Record<string, string>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

interface Ctx {
  app: App;
  headers: Headers;
  orgId: string;
  userId: string;
  partyId?: string | undefined;
}

async function signInOn(app: App, phone: string): Promise<{ token: string; userId: string; orgId: string }> {
  const req = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone } });
  const verify = await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone, code: req.json().devCode } });
  const token = verify.json().accessToken as string;
  const userId = verify.json().userId as string;
  const mine = await app.inject({ method: 'GET', url: '/me/memberships', headers: { authorization: 'Bearer ' + token } });
  const orgId = mine.json().data[0].organizationId as string;
  return { token, userId, orgId };
}

async function setup(): Promise<Ctx> {
  const app = await buildApp({ env: testEnv });
  await app.ready();
  const phone = '09123334455';
  const { token, userId, orgId } = await signInOn(app, phone);
  const headers = { authorization: 'Bearer ' + token };
  return { app, headers: { ...headers, 'x-organization-id': orgId }, orgId, userId };
}

async function post(ctx: Ctx, url: string, payload: Record<string, unknown>, expected: number | number[] = 201): Promise<Json> {
  const res = await ctx.app.inject({ method: 'POST', url, headers: ctx.headers, payload });
  const allowed = Array.isArray(expected) ? expected : [expected];
  if (!allowed.includes(res.statusCode)) {
    throw new Error(`POST ${url} -> ${res.statusCode} (expected ${allowed.join('/')}): ${res.body}`);
  }
  return res.json() as Json;
}

async function get(ctx: Ctx, url: string): Promise<{ status: number; body: Json }> {
  const res = await ctx.app.inject({ method: 'GET', url, headers: ctx.headers });
  return { status: res.statusCode, body: res.json() as Json };
}

interface ListCase {
  name: string;
  path: string;
  envelope: 'data' | 'items' | 'locations' | 'capabilities' | 'versions';
  baseQuery?: string;
  seed: (ctx: Ctx) => Promise<void>;
}

/** ورود کاربر دوم روی همان app برای سناریوهای چندسازمانی. */
async function secondUser(ctx: Ctx, phone = '09123334466'): Promise<{ token: string; orgId: string }> {
  return signInOn(ctx.app, phone);
}

const CASES: ListCase[] = [
  {
    name: 'حساب‌های دفتر کل',
    path: '/accounts',
    envelope: 'data',
    seed: async (ctx) => {
      await post(ctx, '/accounts', { code: '1000', name: 'صندوق', type: 'asset' });
      await post(ctx, '/accounts', { code: '1100', name: 'بانک', type: 'asset' });
    },
  },
  {
    name: 'اسناد حسابداری',
    path: '/journal-entries',
    envelope: 'data',
    seed: async (ctx) => {
      const a = await post(ctx, '/accounts', { code: '2000', name: 'بستانکاران', type: 'liability' });
      const b = await post(ctx, '/accounts', { code: '2100', name: 'سرمایه', type: 'equity' });
      for (const n of ['PG-JE-1', 'PG-JE-2']) {
        await post(ctx, '/journal-entries', {
          number: n, date: '2026-04-01', description: 'سند صفحه‌بندی',
          lines: [
            { accountId: a.data.id, direction: 'debit', amountRial: '1000', description: 'بد' },
            { accountId: b.data.id, direction: 'credit', amountRial: '1000', description: 'بس' },
          ],
        });
      }
    },
  },
  {
    name: 'دعوت‌ها',
    path: '/organizations/ORG/invitations',
    envelope: 'items',
    seed: async (ctx) => {
      await post(ctx, `/organizations/${ctx.orgId}/invitations`, { phone: '09120000011', role: 'viewer' });
      await post(ctx, `/organizations/${ctx.orgId}/invitations`, { phone: '09120000012', role: 'viewer' });
    },
  },
  {
    name: 'اعضا',
    path: '/organizations/ORG/members',
    envelope: 'items',
    seed: async (ctx) => {
      const inv = await post(ctx, `/organizations/${ctx.orgId}/invitations`, { phone: '09123334466', role: 'viewer' });
      const second = await secondUser(ctx, '09123334466');
      const accept = await ctx.app.inject({
        method: 'POST', url: '/invitations/accept',
        headers: { authorization: 'Bearer ' + second.token },
        payload: { token: inv.token },
      });
      if (accept.statusCode !== 201) throw new Error('accept ' + accept.statusCode + ' ' + accept.body);
    },
  },
  {
    name: 'عضویت‌های من',
    path: '/me/memberships',
    envelope: 'data',
    seed: async (ctx) => {
      // کاربر دوم به سازمان اول دعوت و عضو می‌شود؛ سپس با دو عضویت وارد می‌شود.
      const inv = await post(ctx, `/organizations/${ctx.orgId}/invitations`, { phone: '09123334467', role: 'viewer' });
      const second = await secondUser(ctx, '09123334467');
      const accept = await ctx.app.inject({
        method: 'POST', url: '/invitations/accept',
        headers: { authorization: 'Bearer ' + second.token },
        payload: { token: inv.token },
      });
      if (accept.statusCode !== 201) throw new Error('accept ' + accept.statusCode + ' ' + accept.body);
      ctx.headers = { authorization: 'Bearer ' + second.token, 'x-organization-id': second.orgId };
    },
  },
  {
    name: 'قالب‌های سند',
    path: '/documents/templates',
    envelope: 'data',
    seed: async (ctx) => {
      await post(ctx, '/documents/templates', { code: 'TPL-1', name: 'قالب یک' });
      await post(ctx, '/documents/templates', { code: 'TPL-2', name: 'قالب دو' });
    },
  },
  {
    name: 'حساب‌های فلز',
    path: '/metal-accounts',
    envelope: 'data',
    seed: async (ctx) => {
      await post(ctx, '/metal-accounts', { code: 'M-1', name: 'طلای یک', metal: 'gold', fineness: 750 });
      await post(ctx, '/metal-accounts', { code: 'M-2', name: 'طلای دو', metal: 'gold', fineness: 750 });
    },
  },
  {
    name: 'انبارها',
    path: '/warehouses',
    envelope: 'data',
    seed: async (ctx) => {
      await post(ctx, '/warehouses', { code: 'W-1', name: 'انبار یک' });
      await post(ctx, '/warehouses', { code: 'W-2', name: 'انبار دو' });
    },
  },
  {
    name: 'شعبه‌ها',
    path: '/organizations/ORG/locations',
    envelope: 'locations',
    seed: async (ctx) => {
      await post(ctx, `/organizations/${ctx.orgId}/locations`, { name: 'شعبه یک' });
      await post(ctx, `/organizations/${ctx.orgId}/locations`, { name: 'شعبه دو' });
    },
  },
  {
    name: 'قابلیت‌ها',
    path: '/organizations/ORG/capabilities',
    envelope: 'capabilities',
    seed: async (ctx) => {
      await post(ctx, `/organizations/${ctx.orgId}/capabilities`, { capability: 'retail.pos' });
      await post(ctx, `/organizations/${ctx.orgId}/capabilities`, { capability: 'logistics.shipping' });
    },
  },
  {
    name: 'درخواست‌های تأیید',
    path: '/auth/approvals',
    envelope: 'data',
    seed: async (ctx) => {
      await post(ctx, '/auth/approvals', { action: 'ledger:adjust', requestedBy: ctx.userId, payload: {} });
      await post(ctx, '/auth/approvals', { action: 'outbox:replay', requestedBy: ctx.userId, payload: {} });
    },
  },
  {
    name: 'روابط شبکه',
    path: '/network/relationships',
    envelope: 'items',
    seed: async (ctx) => {
      const secondA = await secondUser(ctx, '09123334466');
      const secondB = await secondUser(ctx, '09123334477');
      await post(ctx, '/network/relationships', { toOrganizationId: secondA.orgId, type: 'customer' });
      await post(ctx, '/network/relationships', { toOrganizationId: secondB.orgId, type: 'partner' });
    },
  },
  {
    name: 'رضایت‌های شبکه',
    path: '/network/consents',
    envelope: 'items',
    seed: async (ctx) => {
      const second = await secondUser(ctx);
      const rel = await post(ctx, '/network/relationships', { toOrganizationId: second.orgId, type: 'customer' });
      const relId = rel.id as string;
      const accept = await ctx.app.inject({
        method: 'POST', url: `/network/relationships/${relId}/accept`,
        headers: { authorization: 'Bearer ' + second.token, 'x-organization-id': second.orgId },
      });
      if (accept.statusCode !== 200) throw new Error('accept relation ' + accept.statusCode + ' ' + accept.body);
      await post(ctx, '/network/consents', { relationshipId: relId, consumerOrganizationId: second.orgId, scope: 'catalog:read' });
      await post(ctx, '/network/consents', { relationshipId: relId, consumerOrganizationId: second.orgId, scope: 'price:read' });
    },
  },
  {
    name: 'مراجع تجاری',
    path: '/network/trade-references',
    envelope: 'items',
    seed: async (ctx) => {
      const second = await secondUser(ctx);
      await post(ctx, '/network/trade-references', {
        sellerOrganizationId: ctx.orgId, buyerOrganizationId: second.orgId,
        sourceDocumentType: 'invoice', sourceDocumentId: 'INV-1', correlationId: 'corr-1',
      });
      await post(ctx, '/network/trade-references', {
        sellerOrganizationId: ctx.orgId, buyerOrganizationId: second.orgId,
        sourceDocumentType: 'invoice', sourceDocumentId: 'INV-2', correlationId: 'corr-2',
      });
    },
  },
  {
    name: 'مخاطبان طرف حساب',
    path: '/parties/PARTY/contacts',
    envelope: 'data',
    seed: async (ctx) => {
      const party = await post(ctx, '/parties', { organizationId: ctx.orgId, type: 'customer', name: 'مشتری آزمون' });
      ctx.partyId = party.id as string;
      await post(ctx, `/parties/${ctx.partyId}/contacts`, { label: 'مخاطب یک' });
      await post(ctx, `/parties/${ctx.partyId}/contacts`, { label: 'مخاطب دو' });
    },
  },
  {
    name: 'اسناد سازمان (parties)',
    path: '/documents',
    envelope: 'data',
    seed: async (ctx) => {
      const party = await post(ctx, '/parties', { organizationId: ctx.orgId, type: 'customer', name: 'مشتری اسناد' });
      ctx.partyId = party.id as string;
      const contents = ['aGVsbG8=', 'd29ybGQ='];
      for (let i = 0; i < 2; i++) {
        await post(ctx, '/documents', {
          organizationId: ctx.orgId, ownerType: 'party', ownerId: party.id,
          fileName: `doc-${i + 1}.png`, mimeType: 'image/png', contentBase64: contents[i],
        });
      }
    },
  },
  {
    name: 'نسخه‌های rulebook',
    path: '/api/v1/compliance/rulebooks/versions',
    envelope: 'versions',
    seed: async (ctx) => {
      await post(ctx, '/api/v1/compliance/rulebooks/versions', { code: 'RB-P', content: '{"v":1}' });
      await post(ctx, '/api/v1/compliance/rulebooks/versions', { code: 'RB-P', content: '{"v":2}' });
    },
  },
  {
    name: 'لیست‌های قیمت',
    path: '/pricing/lists',
    envelope: 'data',
    seed: async (ctx) => {
      await post(ctx, '/pricing/lists', { code: 'PL-1', name: 'لیست یک' });
      await post(ctx, '/pricing/lists', { code: 'PL-2', name: 'لیست دو' });
    },
  },
];

describe('صفحه‌بندی — قرارداد sliceList', () => {
  it('سقف/کف limit، offset و سازگاری در نبود پارامترها', () => {
    const items = [1, 2, 3];
    const compat = sliceList(items, {});
    expect(compat).toEqual({ items: [1, 2, 3], total: 3, limit: null, offset: 0, hasMore: false });
    const clamped = sliceList(items, { limit: 9999, offset: 0 });
    expect(clamped.limit).toBe(500);
    expect(sliceList(items, { limit: 0, offset: 0 }).limit).toBe(1);
    expect(sliceList(items, { limit: 1, offset: -5 }).offset).toBe(0);
    expect(sliceList(items, { limit: 2, offset: 1 })).toEqual({ items: [2, 3], total: 3, limit: 2, offset: 1, hasMore: false });
    expect(sliceList(items, { limit: 1, offset: 1 })).toEqual({ items: [2], total: 3, limit: 1, offset: 1, hasMore: true });
  });
});

for (const c of CASES) {
  describe('صفحه‌بندی — ' + c.name, () => {
    it('سازگاری قدیمی در نبود limit/offset و برش درست با limit/hasMore', async () => {
      const ctx = await setup();
      await c.seed(ctx);
      const partyId = ctx.partyId;
      let path = c.path
        .replace('ORG', ctx.orgId)
        .replace('PARTY', partyId ?? ctx.orgId);
      if (c.path === '/documents') {
        path += `?organizationId=${ctx.orgId}&ownerType=party&ownerId=${partyId}`;
      }
      const join = (q: string): string => (path.includes('?') ? path + '&' + q : path + '?' + q);
      const env = c.envelope;

      const compat = await get(ctx, path);
      expect(compat.status).toBe(200);
      const all = compat.body[env] as unknown[];
      expect(Array.isArray(all)).toBe(true);
      expect(all.length).toBeGreaterThanOrEqual(2);
      expect(compat.body.total).toBe(all.length);
      expect(compat.body.limit).toBeNull();
      expect(compat.body.offset).toBe(0);
      expect(compat.body.hasMore).toBe(false);

      // limit=500/offset=0 باید دقیقاً همان فهرست سازگار را با همان ترتیب بدهد.
      const full = await get(ctx, join('limit=500&offset=0'));
      expect(full.status).toBe(200);
      expect(full.body[env]).toEqual(all);
      expect(full.body.total).toBe(all.length);
      expect(full.body.limit).toBe(500);
      expect(full.body.hasMore).toBe(false);

      // صفحهٔ اول با limit=1.
      const first = await get(ctx, join('limit=1&offset=0'));
      expect(first.status).toBe(200);
      expect((first.body[env] as unknown[]).length).toBe(1);
      expect(first.body[env]).toEqual([all[0]]);
      expect(first.body.total).toBe(all.length);
      expect(first.body.limit).toBe(1);
      expect(first.body.offset).toBe(0);
      expect(first.body.hasMore).toBe(true);

      // صفحهٔ آخر: hasMore=false و یک آیتم.
      const last = await get(ctx, join(`limit=1&offset=${all.length - 1}`));
      expect(last.body[env]).toEqual([all[all.length - 1]]);
      expect(last.body.offset).toBe(all.length - 1);
      expect(last.body.hasMore).toBe(false);

      // offset خارج از محدوده: فهرست خالی، hasMore=false، total حفظ می‌شود.
      const beyond = await get(ctx, join('limit=1&offset=99'));
      expect(beyond.body[env]).toEqual([]);
      expect(beyond.body.hasMore).toBe(false);
      expect(beyond.body.total).toBe(all.length);

      // limit بزرگ‌تر از سقف ۵۰۰ در لایهٔ اعتبارسنجی رد می‌شود (۴۰۰).
      const over = await get(ctx, join('limit=9999&offset=0'));
      expect(over.status).toBe(400);

      await ctx.app.close();
    });
  });
}
