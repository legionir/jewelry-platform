/**
 * پوشش RLS در سطح کاتالوگ PostgreSQL (1.4).
 *
 * هر جدولی که ستون organization_id دارد باید RLS فعال + FORCE داشته باشد و
 * دست‌کم یک policy در pg_policies داشته باشد؛ در غیر این صورت دادهٔ چندسازمانی
 * بدون فیلتر قابل خواندن می‌شد. این تست روی DB مهاجرت‌شده (CI) اجرا می‌شود.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { createDb, destroyDb, type JipDb } from '@jip/database';

const databaseUrl = process.env.DATABASE_URL;
const describePg = /^postgres(ql)?:\/\//.test(databaseUrl ?? '') ? describe : describe.skip;

interface RlsRow {
  table_name: string;
  relrowsecurity: boolean;
  relforcerowsecurity: boolean;
  policy_count: string;
}

describePg('کاتالوگ RLS — همهٔ جدول‌های سازمانی (1.4)', () => {
  let db: JipDb;
  beforeAll(() => {
    db = createDb({ databaseUrl: databaseUrl as string });
  });
  afterAll(async () => {
    await destroyDb(db);
  });

  it('هر جدول با ستون organization_id دارای RLS فعال، FORCE و حداقل یک policy است', async () => {
    const result = await sql<RlsRow>`
      SELECT c.relname AS table_name,
             c.relrowsecurity,
             c.relforcerowsecurity,
             (SELECT count(*) FROM pg_policies p
               WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
      FROM information_schema.columns col
      JOIN pg_class c ON c.relname = col.table_name
      JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
      WHERE col.table_schema = 'public' AND col.column_name = 'organization_id'
      ORDER BY c.relname
    `.execute(db);
    const gaps = result.rows
      .filter((row) => !row.relrowsecurity || !row.relforcerowsecurity || Number(row.policy_count) === 0)
      .map((row) => row.table_name);
    expect(result.rows.length).toBeGreaterThanOrEqual(60);
    expect(gaps).toEqual([]);
  });

  it('policy جدول‌های سازمانی به CURRENT_ORG تکیه دارد (fail-closed)', async () => {
    const result = await sql<{ tablename: string; qual: string }>`
      SELECT DISTINCT p.tablename, p.qual
      FROM pg_policies p
      JOIN pg_class c ON c.relname = p.tablename
      WHERE p.schemaname = 'public' AND c.relrowsecurity
    `.execute(db);
    const orgScoped = result.rows.filter((row) => row.qual.includes('current_organization_id'));
    expect(orgScoped.length).toBeGreaterThanOrEqual(60);
  });
});
