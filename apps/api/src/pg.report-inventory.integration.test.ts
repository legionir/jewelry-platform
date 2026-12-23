/**
 * تست یکپارچه PostgreSQL برای مخزن موجودی گزارش‌های compliance (BE-CMP-03).
 *
 * فقط با `DATABASE_URL` معتبر اجرا می‌شود؛ مثل بقیه تست‌های PG اختیاری است:
 *   DATABASE_URL=postgres://postgres:postgres@localhost:5432/jip pnpm --filter @jip/api test
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, destroyDb, migrations, runMigrations, withTenant, type JipDb } from '@jip/database';
import { randomUUID } from 'node:crypto';
import { KyselyReportInventoryRepository } from './contexts/compliance/infrastructure/report-inventory.kysely.js';

const databaseUrl = process.env.DATABASE_URL;
const describePg =
  databaseUrl !== undefined && /^postgres(ql)?:\/\//.test(databaseUrl) ? describe : describe.skip;

describePg('KyselyReportInventoryRepository (Postgres)', () => {
  let db: JipDb;
  const orgId = randomUUID();
  const otherOrgId = randomUUID();
  const repo = () => new KyselyReportInventoryRepository(db);

  beforeAll(async () => {
    db = createDb({ databaseUrl: databaseUrl as string });
    if (process.env.PG_SKIP_MIGRATIONS !== '1') {
      await runMigrations(db, migrations);
    }
    await db
      .insertInto('organizations')
      .values([
        { id: orgId, name: 'Report Org', slug: 'report-inv-' + orgId.slice(0, 8), type: 'retailer', status: 'active' },
        { id: otherOrgId, name: 'Other Org', slug: 'report-inv-' + otherOrgId.slice(0, 8), type: 'retailer', status: 'active' },
      ])
      .execute();

    const lotA = randomUUID();
    const lotB = randomUUID();
    const lotC = randomUUID(); // لات حساب فلزی: نباید در گزارش SKU بیاید
    const lotOther = randomUUID();
    const locationId = randomUUID();

    await withTenant(db, orgId, async (trx) => {
      await trx
        .insertInto('lots')
        .values([
          { id: lotA, organization_id: orgId, source_type: 'sku', source_id: 'sku-1', location_id: locationId, weight_g: '100.500000', fineness: 750 },
          { id: lotB, organization_id: orgId, source_type: 'sku', source_id: 'sku-1', location_id: locationId, weight_g: '40.000000', fineness: 750 },
          { id: lotC, organization_id: orgId, source_type: 'metal_account', source_id: 'acc-1', location_id: locationId, weight_g: '500.000000', fineness: 995 },
        ])
        .execute();
      const postedAt = new Date();
      await trx
        .insertInto('stock_movements')
        .values([
          { organization_id: orgId, lot_id: lotA, location_id: locationId, direction: 'out', weight_g: '30.250000', reason: 'issue', reference_type: 'manual', reference_id: 't1', posted_by: randomUUID(), posted_at: postedAt },
          { organization_id: orgId, lot_id: lotB, location_id: locationId, direction: 'in', weight_g: '5.000000', reason: 'adjustment', reference_type: 'manual', reference_id: 't2', posted_by: randomUUID(), posted_at: postedAt },
        ])
        .execute();
      await trx
        .insertInto('rate_observations')
        .values([
          { organization_id: orgId, metal_code: 'gold', fineness_basis: 995, price_per_gram_rial: '1000000.000000', source_code: 'manual', status: 'approved', valid_from: new Date(Date.now() - 60_000) },
          { organization_id: orgId, metal_code: 'gold', fineness_basis: 995, price_per_gram_rial: '2000000.000000', source_code: 'manual', status: 'approved', valid_from: new Date(Date.now() - 30_000) },
          { organization_id: orgId, metal_code: 'gold', fineness_basis: 995, price_per_gram_rial: '9999999.000000', source_code: 'manual', status: 'pending', valid_from: new Date() },
        ])
        .execute();
    });
    await withTenant(db, otherOrgId, async (trx) => {
      await trx
        .insertInto('lots')
        .values([{ id: lotOther, organization_id: otherOrgId, source_type: 'sku', source_id: 'sku-other', location_id: locationId, weight_g: '1000.000000', fineness: 750 }])
        .execute();
    });
  }, 60_000);

  afterAll(async () => {
    await db.deleteFrom('stock_movements').where('organization_id', 'in', [orgId, otherOrgId]).execute();
    await db.deleteFrom('lots').where('organization_id', 'in', [orgId, otherOrgId]).execute();
    await db.deleteFrom('rate_observations').where('organization_id', 'in', [orgId, otherOrgId]).execute();
    await db.deleteFrom('organizations').where('id', 'in', [orgId, otherOrgId]).execute();
    await destroyDb(db);
  });

  it('aggregates physical weight per SKU across lots minus out movements plus in movements', async () => {
    const rows = await repo().listByOrganization(orgId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.skuId).toBe('sku-1');
    // 100.5 − 30.25 + 40 + 5 = 115.25
    expect(rows[0]?.weightG).toBe('115.2500');
  });

  it('uses the latest approved org-scoped gold rate as rateSnapshot', async () => {
    const rows = await repo().listByOrganization(orgId);
    expect(rows[0]?.rateSnapshot).toBe('2000000.000000');
  });

  it('never leaks rows from another organization', async () => {
    const rows = await repo().listByOrganization(otherOrgId);
    expect(rows.map((r) => r.skuId)).toEqual(['sku-other']);
    expect(rows[0]?.rateSnapshot).toBe('0.000000');
  });
});
