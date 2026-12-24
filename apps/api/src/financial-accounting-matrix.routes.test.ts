/**
 * ماتریس پذیرش مالی (۲.۳): تراز، دورهٔ حسابداری و مغایرت تطبیق.
 *
 * همهٔ سناریوها از مسیر واقعی HTTP (buildApp) اجرا می‌شوند تا قواعد دامنه
 * در مسیر ثبت/معکوس/بستن/بازگشایی/تعدیل اثبات شوند، نه فقط در سطح دامنه.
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
type Headers = Record<string, string>;

async function signIn(app: App, phone: string): Promise<{ token: string; userId: string }> {
  const req = await app.inject({ method: 'POST', url: '/auth/otp/request', payload: { phone } });
  const verify = await app.inject({ method: 'POST', url: '/auth/otp/verify', payload: { phone, code: req.json().devCode } });
  return { token: verify.json().accessToken as string, userId: verify.json().userId as string };
}

async function setup(): Promise<{ app: App; headers: Headers; orgId: string; userId: string }> {
  const app = await buildApp({ env: testEnv });
  await app.ready();
  const { token, userId } = await signIn(app, '09121112233');
  const mine = await app.inject({ method: 'GET', url: '/me/memberships', headers: { authorization: 'Bearer ' + token } });
  const orgId = mine.json().data[0].organizationId as string;
  return { app, orgId, userId, headers: { authorization: 'Bearer ' + token, 'x-organization-id': orgId } };
}

async function account(app: App, headers: Headers, code: string, name: string, type = 'asset'): Promise<string> {
  const res = await app.inject({ method: 'POST', url: '/accounts', headers, payload: { code, name, type } });
  expect(res.statusCode).toBe(201);
  return res.json().data.id as string;
}

async function draftEntry(
  app: App,
  headers: Headers,
  input: { number: string; date: string; debitAccountId: string; creditAccountId: string; amountRial: string },
): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/journal-entries',
    headers,
    payload: {
      number: input.number,
      date: input.date,
      description: 'سند آزمون',
      lines: [
        { accountId: input.debitAccountId, direction: 'debit', amountRial: input.amountRial, description: 'بد' },
        { accountId: input.creditAccountId, direction: 'credit', amountRial: input.amountRial, description: 'بس' },
      ],
    },
  });
  expect(res.statusCode).toBe(201);
  return res.json().data.id as string;
}

async function post(app: App, headers: Headers, id: string, userId: string): Promise<void> {
  const res = await app.inject({ method: 'POST', url: '/journal-entries/' + id + '/post', headers, payload: { postedBy: userId } });
  expect(res.statusCode).toBe(200);
}

describe('ماتریس ۲.۳ — تراز و دفتر', () => {
  it('ترازنامه فقط posted را می‌شمارد، متوازن است و پس از reversal خالص صفر می‌شود', async () => {
    const { app, headers, userId } = await setup();
    const cash = await account(app, headers, '1000', 'صندوق');
    const revenue = await account(app, headers, '4000', 'درآمد', 'revenue');

    const draftId = await draftEntry(app, headers, { number: 'JE-M1', date: '2026-04-05', debitAccountId: cash, creditAccountId: revenue, amountRial: '5000' });
    const beforePost = await app.inject({ method: 'GET', url: '/reports/accounting/trial-balance', headers });
    expect(beforePost.statusCode).toBe(200);
    expect(beforePost.json().data.rows).toHaveLength(0);
    expect(beforePost.json().data.balanced).toBe(true);

    await post(app, headers, draftId, userId);
    const afterPost = await app.inject({ method: 'GET', url: '/reports/accounting/trial-balance', headers });
    expect(afterPost.json().data.balanced).toBe(true);
    expect(afterPost.json().data.debitRial).toBe(afterPost.json().data.creditRial);
    expect(afterPost.json().data.debitRial).toBe('5000');
    const cashRow = (afterPost.json().data.rows as Array<{ accountId: string; netRial: string }>).find((r) => r.accountId === cash);
    expect(cashRow?.netRial).toBe('5000');

    const reversal = await app.inject({ method: 'POST', url: '/journal-entries/' + draftId + '/reverse', headers, payload: { postedBy: userId } });
    expect(reversal.statusCode).toBe(201);
    expect(reversal.json().data.reversalOfId).toBe(draftId);

    const afterReverse = await app.inject({ method: 'GET', url: '/reports/accounting/trial-balance', headers });
    expect(afterReverse.json().data.balanced).toBe(true);
    const rows = afterReverse.json().data.rows as Array<{ accountId: string; netRial: string }>;
    expect(rows.every((r) => r.netRial === '0')).toBe(true);

    const again = await app.inject({ method: 'POST', url: '/journal-entries/' + draftId + '/reverse', headers, payload: { postedBy: userId } });
    expect(again.statusCode).toBe(422);
    expect(again.json().error.code).toBe('ALREADY_REVERSED');
  });
});

describe('ماتریس ۲.۳ — دورهٔ حسابداری', () => {
  it('ثبت در دورهٔ بسته و خارج بازه رد می‌شود؛ بازگشایی مجدد را ممکن می‌کند و projection درست است', async () => {
    const { app, headers, orgId, userId } = await setup();
    const cash = await account(app, headers, '1000', 'صندوق');
    const revenue = await account(app, headers, '4000', 'درآمد', 'revenue');

    const first = await app.inject({
      method: 'POST', url: '/fiscal-periods', headers,
      payload: { fiscalYear: 1405, sequence: 1, startDate: '2026-03-21', endDate: '2026-04-20' },
    });
    expect(first.statusCode).toBe(201);
    const second = await app.inject({
      method: 'POST', url: '/fiscal-periods', headers,
      payload: { fiscalYear: 1405, sequence: 2, startDate: '2026-04-21', endDate: '2026-05-20' },
    });
    expect(second.statusCode).toBe(201);

    const insideId = await draftEntry(app, headers, { number: 'JE-P1', date: '2026-04-05', debitAccountId: cash, creditAccountId: revenue, amountRial: '10000' });
    await post(app, headers, insideId, userId);

    const outsideId = await draftEntry(app, headers, { number: 'JE-P2', date: '2026-06-01', debitAccountId: cash, creditAccountId: revenue, amountRial: '7000' });
    const outsidePost = await app.inject({ method: 'POST', url: '/journal-entries/' + outsideId + '/post', headers, payload: { postedBy: userId } });
    expect(outsidePost.statusCode).toBe(422);
    expect(outsidePost.json().error.code).toBe('JOURNAL_OUTSIDE_PERIOD');

    const closed = await app.inject({ method: 'POST', url: '/fiscal-periods/' + first.json().data.id + '/close', headers, payload: { nextSequence: 2, closedBy: userId } });
    expect(closed.statusCode).toBe(200);
    const projection = closed.json().data.carryForward;
    expect(projection).toMatchObject({ fromSequence: 1, toSequence: 2, debitRial: '10000', creditRial: '10000', netRial: '0', journalEntryCount: 1 });

    const lateId = await draftEntry(app, headers, { number: 'JE-P3', date: '2026-04-10', debitAccountId: cash, creditAccountId: revenue, amountRial: '3000' });
    const latePost = await app.inject({ method: 'POST', url: '/journal-entries/' + lateId + '/post', headers, payload: { postedBy: userId } });
    expect(latePost.statusCode).toBe(422);
    expect(latePost.json().error.code).toBe('JOURNAL_IN_CLOSED_PERIOD');

    const lateReverse = await app.inject({ method: 'POST', url: '/journal-entries/' + insideId + '/reverse', headers, payload: { postedBy: userId } });
    expect(lateReverse.statusCode).toBe(422);
    expect(lateReverse.json().error.code).toBe('JOURNAL_IN_CLOSED_PERIOD');

    const closeAgain = await app.inject({ method: 'POST', url: '/fiscal-periods/' + first.json().data.id + '/close', headers, payload: { nextSequence: 2, closedBy: userId } });
    expect(closeAgain.statusCode).toBe(422);
    expect(closeAgain.json().error.code).toBe('PERIOD_ALREADY_CLOSED');

    const rejectByAccountant = await inviteAndSignIn(app, headers, orgId, 'accountant', '09121112244');
    const forbidden = await app.inject({
      method: 'POST', url: '/fiscal-periods/' + first.json().data.id + '/reopen', headers: rejectByAccountant,
      payload: { reason: 'اصلاح ثبت', reopenedBy: rejectByAccountant['x-user-id'] },
    });
    expect(forbidden.statusCode).toBe(403);

    const reopenOpen = await app.inject({ method: 'POST', url: '/fiscal-periods/' + second.json().data.id + '/reopen', headers, payload: { reason: 'اصلاح ثبت', reopenedBy: userId } });
    expect(reopenOpen.statusCode).toBe(422);
    expect(reopenOpen.json().error.code).toBe('PERIOD_NOT_CLOSED');

    const reopened = await app.inject({ method: 'POST', url: '/fiscal-periods/' + first.json().data.id + '/reopen', headers, payload: { reason: 'اصلاح ثبت اشتباه', reopenedBy: userId } });
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json().data.status).toBe('open');
    expect(reopened.json().data.reopenReason).toBe('اصلاح ثبت اشتباه');

    await post(app, headers, lateId, userId);
  });
});

async function inviteAndSignIn(app: App, ownerHeaders: Headers, orgId: string, role: string, phone: string): Promise<Headers> {
  const invited = await app.inject({
    method: 'POST', url: '/organizations/' + orgId + '/invitations', headers: ownerHeaders,
    payload: { phone, role },
  });
  expect(invited.statusCode).toBe(201);
  const { token, userId } = await signIn(app, phone);
  const accepted = await app.inject({
    method: 'POST', url: '/invitations/accept', headers: { authorization: 'Bearer ' + token },
    payload: { token: invited.json().token },
  });
  expect(accepted.statusCode).toBe(201);
  return { authorization: 'Bearer ' + token, 'x-organization-id': orgId, 'x-user-id': userId };
}

describe('ماتریس ۲.۳ — مغایرت تطبیق', () => {
  it('شمارش matched تعدیل نمی‌خواهد؛ مغایرت فقط یک adjustment و فقط به دفتر posted می‌گیرد؛ کسری/مازاد درست محاسبه می‌شود', async () => {
    const { app, headers, userId } = await setup();
    const cash = await account(app, headers, '1000', 'صندوق');
    const revenue = await account(app, headers, '4000', 'درآمد', 'revenue');

    const matched = await app.inject({
      method: 'POST', url: '/reconciliations/counts', headers,
      payload: { accountId: cash, witnessedBy: 'w1', location: 'صندوق', method: 'physical', ledgerAmountRial: '50000', physicalAmountRial: '50000' },
    });
    expect(matched.statusCode).toBe(201);
    expect(matched.json().data.status).toBe('matched');
    expect(matched.json().data.differenceRial).toBe('0');
    const noVariance = await app.inject({
      method: 'POST', url: '/reconciliations/adjustments', headers,
      payload: { countId: matched.json().data.id, journalEntryId: 'x', reason: 'بدون مغایرت', approvedBy: userId },
    });
    expect(noVariance.statusCode).toBe(422);
    expect(noVariance.json().error.code).toBe('RECONCILIATION_ALREADY_MATCHED');

    // مازاد: physical > ledger → difference مثبت و amount adjustment اندازهٔ مطلق است.
    const surplus = await app.inject({
      method: 'POST', url: '/reconciliations/counts', headers,
      payload: { accountId: cash, witnessedBy: 'w1', location: 'صندوق', method: 'physical', ledgerAmountRial: '80000', physicalAmountRial: '87500' },
    });
    expect(surplus.statusCode).toBe(201);
    expect(surplus.json().data.differenceRial).toBe('7500');
    expect(surplus.json().data.status).toBe('variance');

    const draftJe = await draftEntry(app, headers, { number: 'JE-ADJ-D', date: '2026-04-10', debitAccountId: cash, creditAccountId: revenue, amountRial: '7500' });
    const onDraft = await app.inject({
      method: 'POST', url: '/reconciliations/adjustments', headers,
      payload: { countId: surplus.json().data.id, journalEntryId: draftJe, reason: 'مازاد صندوق', approvedBy: userId },
    });
    expect(onDraft.statusCode).toBe(422);
    expect(onDraft.json().error.code).toBe('INVALID_ADJUSTMENT_JOURNAL');

    await post(app, headers, draftJe, userId);
    const adjusted = await app.inject({
      method: 'POST', url: '/reconciliations/adjustments', headers,
      payload: { countId: surplus.json().data.id, journalEntryId: draftJe, reason: 'مازاد صندوق', approvedBy: userId },
    });
    expect(adjusted.statusCode).toBe(201);
    expect(adjusted.json().data.amountRial).toBe('7500');
    expect(adjusted.json().data.countId).toBe(surplus.json().data.id);

    const duplicate = await app.inject({
      method: 'POST', url: '/reconciliations/adjustments', headers,
      payload: { countId: surplus.json().data.id, journalEntryId: draftJe, reason: 'مازاد صندوق دوباره', approvedBy: userId },
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().error.code).toBe('RECONCILIATION_ALREADY_ADJUSTED');

    // شمارش سازمان دیگر از این سازمان قابل تعدیل نیست (tenant boundary).
    const { app: otherApp, headers: otherHeaders } = await setup();
    const otherCash = await account(otherApp, otherHeaders, '1000', 'صندوق');
    const otherCount = await otherApp.inject({
      method: 'POST', url: '/reconciliations/counts', headers: otherHeaders,
      payload: { accountId: otherCash, witnessedBy: 'w2', location: 'صندوق دیگر', method: 'physical', ledgerAmountRial: '1000', physicalAmountRial: '900' },
    });
    expect(otherCount.statusCode).toBe(201);
    const foreign = await app.inject({
      method: 'POST', url: '/reconciliations/adjustments', headers,
      payload: { countId: otherCount.json().data.id, journalEntryId: draftJe, reason: 'تلاش بین‌سازمانی', approvedBy: userId },
    });
    expect(foreign.statusCode).toBe(422);
    expect(foreign.json().error.code).toBe('RECONCILIATION_COUNT_NOT_FOUND');

    const adjustments = await app.inject({ method: 'GET', url: '/reconciliations/adjustments', headers });
    expect(adjustments.json().data).toHaveLength(1);
  });
});
