/**
 * تست یکپارچه PostgreSQL برای ثبت اتمیک تسویه‌نامه (آیتم ۱.۲ پلن اجرایی).
 *
 * روی PostgreSQL واقعی (نقش غیر-superuser با RLS) بررسی می‌کند:
 *  - rollback واقعی: خطای بعد از درج سند (حساب فلزی ناموجود) هیچ ردیفی از
 *    سند، زیرمجموعه، تسویه‌نامه، حرکت فلز، outbox یا کلید idempotency باقی نمی‌گذارد؛
 *  - تلاش مجدد با همان شماره/کلید پس از رفع خطا موفق و غیر-replay است؛
 *  - اجرای هم‌زمان دو درخواست با همان کلید: یکی واقعی، دیگری replay؛
 *    فقط یک سند/تسویه/پیام ساخته می‌شود (سریال‌سازی با FOR UPDATE).
 *
 * فقط با DATABASE_URL معتبر اجرا می‌شود:
 *   DATABASE_URL=postgres://jip_app:jip_app@localhost:5432/jip npx vitest run src/pg.atomic-settlement.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { createDb, destroyDb, migrations, runMigrations, withTenant, type JipDb } from '@jip/database';
import { randomUUID } from 'node:crypto';
import { createPgAtomicPostingExecutor } from './contexts/shared/infrastructure/atomic-posting.js';
import { postSettlementUseCase, type PostSettlementDeps } from './contexts/financial-accounting/application/post-settlement.js';
import { KyselyAccountRepository } from './contexts/financial-accounting/infrastructure/kysely.repositories.js';
import { createDefaultAccounts } from './contexts/financial-accounting/domain/chart-of-accounts.js';

const databaseUrl = process.env.DATABASE_URL;
const describePg =
  databaseUrl !== undefined && /^postgres(ql)?:\/\//.test(databaseUrl) ? describe : describe.skip;

describePg('postSettlementUseCase اتمیک روی PostgreSQL واقعی', () => {
  let db: JipDb;
  const orgId = randomUUID();
  const partyId = randomUUID();
  const userId = randomUUID();
  const cashAccountId = randomUUID();
  const bankAccountId = randomUUID();
  const receivableAccountId = randomUUID();
  const goldAccountId = randomUUID();
  let deps: PostSettlementDeps;

  const countRows = async (table: string, where: string, value: string): Promise<number> => {
    const result = await withTenant(db, orgId, async (trx) => {
      const rows = await sql<{ count: string }>`
        select count(*)::text as count from ${sql.table(table)} where ${sql.raw(where)} = ${value}::uuid
      `.execute(trx);
      return Number(rows.rows[0]?.count ?? '0');
    });
    return result;
  };

  beforeAll(async () => {
    db = createDb({ databaseUrl: databaseUrl as string });
    if (process.env.PG_SKIP_MIGRATIONS !== '1') {
      await runMigrations(db, migrations);
    }
    await db
      .insertInto('organizations')
      .values({ id: orgId, name: 'Atomic Settlement Org', slug: 'atomic-settle-' + orgId.slice(0, 8), type: 'retailer', status: 'active' })
      .execute();

    const ids: Record<string, string> = {
      '1000': cashAccountId,
      '1100': bankAccountId,
      '1200': receivableAccountId,
    };
    const accounts = createDefaultAccounts({ organizationId: orgId, idGenerator: { generate: () => randomUUID() } });
    await withTenant(db, orgId, async (trx) => {
      for (const account of accounts) {
        const id = ids[account.code] ?? account.id;
        await trx
          .insertInto('accounts')
          .values({
            id,
            organization_id: orgId,
            code: account.code,
            name: account.name,
            type: account.type,
            parent_account_id: null,
            is_active: true,
          })
          .execute();
      }
      await trx
        .insertInto('metal_accounts')
        .values({ id: goldAccountId, organization_id: orgId, code: 'GOLD-1', name: 'حساب طلای تسویه', metal: 'gold', fineness: 750, is_active: true })
        .execute();
      // تسویهٔ طلا یک credit (برداشت از موجودی) ثبت می‌کند؛ ماندهٔ اولیه لازم است.
      await trx.insertInto('metal_movements').values({
        id: randomUUID(), organization_id: orgId, account_id: goldAccountId,
        direction: 'debit', weight_g: '20.000000', fineness: 750,
        fine_gold_equivalent_g: '15.000000', reason: 'opening',
        reference_type: 'manual', reference_id: null,
        idempotency_key: 'settlement-fixture-opening', reversal_of_id: null,
        posted_by: userId,
      }).execute();
    });

    deps = {
      atomicPosting: createPgAtomicPostingExecutor(db),
      accountRepository: new KyselyAccountRepository(db),
      clock: { now: () => new Date() },
      idGenerator: { generate: () => randomUUID() },
    };
  });

  afterAll(async () => {
    if (db !== undefined) await destroyDb(db);
  });

  it('rollback واقعی: خطای حساب فلزی ناموجود سند/زیرمجموعه/تسویه/outbox را برمی‌گرداند و تلاش مجدد موفق است', async () => {
    const number = 'ST-RB-1';
    const missingGoldAccount = randomUUID();

    await expect(
      postSettlementUseCase(deps, {
        organizationId: orgId,
        number,
        partyId,
        method: 'gold',
        amountRial: '12000000',
        postedBy: userId,
        debitAccountId: cashAccountId,
        goldAccountId: missingGoldAccount,
        goldWeightG: '10.000000',
        goldFineness: 750,
      }),
    ).rejects.toMatchObject({ code: 'METAL_ACCOUNT_NOT_FOUND' });

    // هیچ ردیفی از هیچ نوشتنی نباید مانده باشد.
    expect(await countRows('journal_entries', 'organization_id', orgId)).toBe(0);
    const lines = await withTenant(db, orgId, async (trx) =>
      sql<{ count: string }>`
        select count(*)::text as count from journal_lines
        where journal_entry_id in (select id from journal_entries where organization_id = ${orgId}::uuid)
      `.execute(trx));
    expect(Number(lines.rows[0]?.count ?? '0')).toBe(0);
    expect(await countRows('party_ledger_entries', 'organization_id', orgId)).toBe(0);
    expect(await countRows('settlements', 'organization_id', orgId)).toBe(0);
    expect(await countRows('metal_movements', 'organization_id', orgId)).toBe(1);
    expect(await countRows('atomic_postings', 'organization_id', orgId)).toBe(0);
    const outbox = await withTenant(db, orgId, async (trx) =>
      sql<{ count: string }>`select count(*)::text as count from outbox_messages where organization_id = ${orgId}::uuid and topic = 'settlement.posted'`.execute(trx));
    expect(Number(outbox.rows[0]?.count ?? '0')).toBe(0);

    // همان شماره پس از رفع خطا (حساب فلزی واقعی) باید موفق شود و replay نباشد.
    const ok = await postSettlementUseCase(deps, {
      organizationId: orgId,
      number,
      partyId,
      method: 'gold',
      amountRial: '12000000',
      postedBy: userId,
      debitAccountId: cashAccountId,
      goldAccountId,
      goldWeightG: '10.000000',
      goldFineness: 750,
    });
    expect(ok.replayed).toBe(false);
    expect(ok.metalMovementId).not.toBeNull();
    expect(await countRows('journal_entries', 'organization_id', orgId)).toBe(1);
    expect(await countRows('party_ledger_entries', 'organization_id', orgId)).toBe(1);
    expect(await countRows('settlements', 'organization_id', orgId)).toBe(1);
    expect(await countRows('metal_movements', 'organization_id', orgId)).toBe(2);
    expect(await countRows('atomic_postings', 'organization_id', orgId)).toBe(1);

    // تکرار همان درخواست: نتیجهٔ ذخیره‌شده، بدون ردیف جدید.
    const replay = await postSettlementUseCase(deps, {
      organizationId: orgId,
      number,
      partyId,
      method: 'gold',
      amountRial: '12000000',
      postedBy: userId,
      debitAccountId: cashAccountId,
      goldAccountId,
      goldWeightG: '10.000000',
      goldFineness: 750,
    });
    expect(replay.replayed).toBe(true);
    expect(replay.journalEntryId).toBe(ok.journalEntryId);
    expect(await countRows('journal_entries', 'organization_id', orgId)).toBe(1);
    expect(await countRows('metal_movements', 'organization_id', orgId)).toBe(2);
  });

  it('concurrency: دو درخواست هم‌زمان با کلید یکسان → یک ثبت واقعی، یکی replay، بدون سند دوم', async () => {
    const number = 'ST-CONC-1';
    const input = {
      organizationId: orgId,
      number,
      partyId,
      method: 'bank' as const,
      amountRial: '2500000',
      postedBy: userId,
    };
    const [first, second] = await Promise.all([
      postSettlementUseCase(deps, input),
      postSettlementUseCase(deps, input),
    ]);
    expect([first.replayed, second.replayed].sort()).toEqual([false, true]);
    expect(first.journalEntryId).toBe(second.journalEntryId);
    expect(first.settlement.id).toBe(second.settlement.id);

    const settlements = await withTenant(db, orgId, async (trx) =>
      sql<{ count: string }>`select count(*)::text as count from settlements where organization_id = ${orgId}::uuid and number = ${number}`.execute(trx));
    expect(Number(settlements.rows[0]?.count ?? '0')).toBe(1);
    const entries = await withTenant(db, orgId, async (trx) =>
      sql<{ count: string }>`select count(*)::text as count from journal_entries where organization_id = ${orgId}::uuid and number = ${'S-' + number}`.execute(trx));
    expect(Number(entries.rows[0]?.count ?? '0')).toBe(1);
    const outbox = await withTenant(db, orgId, async (trx) =>
      sql<{ count: string }>`select count(*)::text as count from outbox_messages where organization_id = ${orgId}::uuid and correlation_id = ${first.settlement.id}`.execute(trx));
    expect(Number(outbox.rows[0]?.count ?? '0')).toBe(1);
  });

  it('سند ثبت‌شده متوازن و بدهکار = صندوق/بانک، بستانکار = دریافتنی طرف‌حساب است', async () => {
    const number = 'ST-BAL-1';
    const result = await postSettlementUseCase(deps, {
      organizationId: orgId,
      number,
      partyId,
      method: 'cash',
      amountRial: '300000',
      postedBy: userId,
    });
    const rows = await withTenant(db, orgId, async (trx) =>
      sql<{ account_id: string; direction: string; amount_rial: string; party_id: string | null }>`
        select account_id, direction, amount_rial::text as amount_rial, party_id
        from journal_lines where journal_entry_id = ${result.journalEntryId}::uuid
      `.execute(trx));
    expect(rows.rows).toHaveLength(2);
    const debit = rows.rows.find((row) => row.direction === 'debit');
    const credit = rows.rows.find((row) => row.direction === 'credit');
    expect(debit?.account_id).toBe(cashAccountId);
    expect(credit?.account_id).toBe(receivableAccountId);
    expect(credit?.party_id).toBe(partyId);
    expect(debit?.amount_rial).toBe('300000');
    expect(credit?.amount_rial).toBe('300000');
  });
});
