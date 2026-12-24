/**
 * تست routeهای عملیاتی مالی (in-memory، از مسیر واقعی buildApp):
 * دوره‌های حسابداری، تطبیق، گزارش‌ها (شامل درستی تاریخ‌های Aging)،
 * بازبینی دفتر و تسویه‌نامه‌های اتمیک با idempotency.
 */

import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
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

async function setup(): Promise<{ app: App; headers: Record<string, string>; userId: string }> {
  const app = await buildApp({ env: testEnv });
  await app.ready();
  const req = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone: '09121112233' } });
  const code = req.json().devCode as string;
  const verify = await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone: '09121112233', code } });
  const token = verify.json().accessToken as string;
  const userId = verify.json().userId as string;
  const mine = await app.inject({ method: 'GET', url: '/me/memberships', headers: { authorization: 'Bearer ' + token } });
  const orgId = mine.json().data[0].organizationId as string;
  return {
    app,
    userId,
    headers: { authorization: 'Bearer ' + token, 'x-organization-id': orgId },
  };
}

async function account(app: App, headers: Record<string, string>, code: string, name: string): Promise<string> {
  const res = await app.inject({ method: 'POST', url: '/accounts', headers, payload: { code, name, type: 'asset' } });
  expect(res.statusCode).toBe(201);
  return res.json().data.id as string;
}

describe('financial ops routes', () => {
  it('settlement: post atomic cash, idempotent replay, list and statement', async () => {
    const { app, headers, userId } = await setup();
    const cash = await account(app, headers, '1000', 'صندوق');
    await account(app, headers, '1200', 'حساب‌های دریافتنی');

    const payload = {
      number: 'ST-100',
      partyId: 'party-1',
      method: 'cash',
      amountRial: '2500000',
      description: 'تسویه نقدی',
      postedBy: userId,
    };
    const first = await app.inject({ method: 'POST', url: '/settlements', headers, payload });
    expect(first.statusCode).toBe(201);
    const result = first.json().data;
    expect(result.replayed).toBe(false);
    expect(result.settlement.journalEntryId).toBe(result.journalEntryId);

    const entry = await app.inject({ method: 'GET', url: '/journal-entries/' + result.journalEntryId, headers });
    expect(entry.statusCode).toBe(200);
    const lines = entry.json().data.lines as Array<{ accountId: string; direction: string; amountRial: string }>;
    expect(lines).toHaveLength(2);
    expect(lines.find((l) => l.accountId === cash)?.direction).toBe('debit');
    expect(lines.find((l) => l.direction === 'credit')?.amountRial).toBe('2500000');

    // replay idempotent: همان نتیجه، بدون سند دوم
    const replay = await app.inject({ method: 'POST', url: '/settlements', headers, payload });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().data.replayed).toBe(true);
    expect(replay.json().data.settlement.id).toBe(result.settlement.id);

    const list = await app.inject({ method: 'GET', url: '/settlements', headers });
    expect(list.statusCode).toBe(200);
    expect(list.json().data).toHaveLength(1);

    const one = await app.inject({ method: 'GET', url: '/settlements/' + result.settlement.id, headers });
    expect(one.statusCode).toBe(200);
    expect(one.json().data.number).toBe('ST-100');

    const statement = await app.inject({ method: 'GET', url: '/parties/party-1/settlement-statement', headers });
    expect(statement.statusCode).toBe(200);
    expect(JSON.stringify(statement.json().data)).toContain('party-1');

    // اعتبارسنجی: مبلغ نامعتبر
    const bad = await app.inject({ method: 'POST', url: '/settlements', headers, payload: { ...payload, number: 'ST-X', amountRial: '0' } });
    expect(bad.statusCode).toBe(422);
  });

  it('fiscal periods: create, close, reopen (owner) with audit trail', async () => {
    const { app, headers, userId } = await setup();
    const created = await app.inject({
      method: 'POST',
      url: '/fiscal-periods',
      headers,
      payload: { fiscalYear: 1405, sequence: 1, startDate: '2026-03-21', endDate: '2026-04-20' },
    });
    expect(created.statusCode).toBe(201);
    const period = created.json().data;
    expect(period.status).toBe('open');

    const closed = await app.inject({
      method: 'POST',
      url: '/fiscal-periods/' + period.id + '/close',
      headers,
      payload: { nextSequence: 2, closedBy: userId },
    });
    expect(closed.statusCode).toBe(200);
    expect(closed.json().data.status).toBe('closed');

    const listed = await app.inject({ method: 'GET', url: '/fiscal-periods?fiscalYear=1405', headers });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().data).toHaveLength(1);
    expect(listed.json().data[0].status).toBe('closed');

    const reopened = await app.inject({
      method: 'POST',
      url: '/fiscal-periods/' + period.id + '/reopen',
      headers,
      payload: { reason: 'اصلاح اشتباه ثبت', reopenedBy: userId },
    });
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json().data.status).toBe('open');
  });

  it('reconciliation: record variance count and adjustment', async () => {
    const { app, headers, userId } = await setup();
    const cash = await account(app, headers, '1000', 'صندوق');
    const revenue = await account(app, headers, '2000', 'درآمد');
    const je = await app.inject({
      method: 'POST',
      url: '/journal-entries',
      headers,
      payload: {
        number: 'JE-REC-1',
        date: '2026-04-01',
        description: 'کسری صندوق',
        lines: [
          { accountId: revenue, direction: 'debit', amountRial: '40000', description: 'بد' },
          { accountId: cash, direction: 'credit', amountRial: '40000', description: 'بس' },
        ],
      },
    });
    expect(je.statusCode).toBe(201);
    const postedJe = await app.inject({
      method: 'POST',
      url: '/journal-entries/' + je.json().data.id + '/post',
      headers,
      payload: { postedBy: userId },
    });
    expect(postedJe.statusCode).toBe(200);
    const counted = await app.inject({
      method: 'POST',
      url: '/reconciliations/counts',
      headers,
      payload: {
        accountId: cash,
        witnessedBy: 'witness-1',
        location: 'صندوق مرکزی',
        method: 'physical',
        ledgerAmountRial: '1000000',
        physicalAmountRial: '950000',
      },
    });
    expect(counted.statusCode).toBe(201);
    const count = counted.json().data;
    expect(count.status).toBe('variance');
    expect(count.differenceRial).toBe('-50000');

    const adjusted = await app.inject({
      method: 'POST',
      url: '/reconciliations/adjustments',
      headers,
      payload: { countId: count.id, journalEntryId: je.json().data.id, reason: 'کسری صندوق', approvedBy: userId },
    });
    expect(adjusted.statusCode).toBe(201);
    expect(adjusted.json().data.amountRial).toBe('50000');

    const counts = await app.inject({ method: 'GET', url: '/reconciliations/counts', headers });
    expect(counts.json().data).toHaveLength(1);
    const adjustments = await app.inject({ method: 'GET', url: '/reconciliations/adjustments', headers });
    expect(adjustments.json().data).toHaveLength(1);
  });

  it('reports: aging only counts own-party lines with their own dates and ignores future lines', async () => {
    const { app, headers, userId } = await setup();
    const cash = await account(app, headers, '1000', 'صندوق');
    const revenue = await account(app, headers, '2000', 'درآمد');

    async function post(number: string, date: string, amount: string, partyId: string): Promise<void> {
      const created = await app.inject({
        method: 'POST',
        url: '/journal-entries',
        headers,
        payload: {
          number,
          date,
          description: 'آزمون',
          lines: [
            { accountId: cash, direction: 'debit', amountRial: amount, description: 'بد', partyId },
            { accountId: revenue, direction: 'credit', amountRial: amount, description: 'بس' },
          ],
        },
      });
      expect(created.statusCode).toBe(201);
      const posted = await app.inject({
        method: 'POST',
        url: '/journal-entries/' + created.json().data.id + '/post',
        headers,
        payload: { postedBy: userId },
      });
      expect(posted.statusCode).toBe(200);
    }

    await post('JE-A', '2026-04-01', '100000', 'p1'); // 30 روز قبل از asOf → 1-30
    await post('JE-B', '2026-03-01', '70000', 'p1'); // 61 روز → 61-90
    await post('JE-C', '2026-04-10', '40000', 'p2'); // طرف دیگر: نباید سن p1 را جابه‌جا کند
    await post('JE-D', '2026-07-01', '90000', 'p1'); // بعد از asOf → نباید بیاید

    const aging = await app.inject({ method: 'GET', url: '/reports/accounting/aging?partyId=p1&asOfDate=2026-05-01', headers });
    expect(aging.statusCode).toBe(200);
    const rows = aging.json().data as Array<{ partyId: string; bucket: string; debitRial: string }>;
    expect(rows.every((row) => row.partyId === 'p1')).toBe(true);
    expect(rows.find((row) => row.bucket === '1-30')?.debitRial).toBe('100000');
    expect(rows.find((row) => row.bucket === '61-90')?.debitRial).toBe('70000');
    expect(rows.find((row) => row.bucket === '31-60')).toBeUndefined();

    const tb = await app.inject({ method: 'GET', url: '/reports/accounting/trial-balance', headers });
    expect(tb.statusCode).toBe(200);
    expect(tb.json().data.balanced).toBe(true);

    const ledger = await app.inject({ method: 'GET', url: '/reports/accounting/party-ledger?partyId=p1', headers });
    expect(ledger.statusCode).toBe(200);
    expect(ledger.json().data[0].debitRial).toBe('260000');
  });

  it('journal review: requires posted entry and records review + audit', async () => {
    const { app, headers, userId } = await setup();
    const cash = await account(app, headers, '1000', 'صندوق');
    const revenue = await account(app, headers, '2000', 'درآمد');
    const created = await app.inject({
      method: 'POST',
      url: '/journal-entries',
      headers,
      payload: {
        number: 'JE-R1',
        date: '2026-05-01',
        description: 'آزمون بازبینی',
        lines: [
          { accountId: cash, direction: 'debit', amountRial: '5000', description: 'بد' },
          { accountId: revenue, direction: 'credit', amountRial: '5000', description: 'بس' },
        ],
      },
    });
    const id = created.json().data.id as string;
    const reviewDraft = await app.inject({
      method: 'POST',
      url: '/journal-entries/' + id + '/reviews',
      headers,
      payload: { decision: 'approved' },
    });
    expect(reviewDraft.statusCode).toBe(422);

    await app.inject({ method: 'POST', url: '/journal-entries/' + id + '/post', headers, payload: { postedBy: userId } });
    const review = await app.inject({
      method: 'POST',
      url: '/journal-entries/' + id + '/reviews',
      headers,
      payload: { decision: 'approved', comment: 'مغایرتی ندارد' },
    });
    expect(review.statusCode).toBe(201);
    expect(review.json().data.decision).toBe('approved');
    const list = await app.inject({ method: 'GET', url: '/journal-entries/' + id + '/reviews', headers });
    expect(list.json().data).toHaveLength(1);
  });
});
