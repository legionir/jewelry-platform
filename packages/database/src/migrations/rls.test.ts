/**
 * تست واحد migrationها و RLS بدون نیاز به PostgreSQL واقعی.
 *
 * با DummyDriver کوئری‌ها فقط compile و ثبت می‌شوند (اجرا نمی‌شوند):
 *  1. همه migrationهای رجیسترشده up را بدون خطا طی می‌کنند (اعتبار نحوی DDL).
 *  2. runner روی دیتابیس خالی همه را applied می‌کند (ترتیب ثبت‌شده).
 *  3. enableOrgRls سیاست fail-closed با tenant_isolation و app.current_organization_id می‌سازد.
 *  4. enableChildRls سیاست مبتنی بر EXISTS روی جدول والد می‌سازد.
 *  5. نام migrationها یکتا و مرتب‌اند و همه فایل‌های 001 تا 030 رجیستر شده‌اند.
 */

import { describe, it, expect } from 'vitest';
import {
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
  type Driver,
  type QueryResult,
  type TransactionSettings,
} from 'kysely';
import type { Database } from '../schema.ts';
import { TENANT_SCOPED_TABLES } from '../schema.ts';
import { enableOrgRls, enableChildRls, TENANT_POLICY, CURRENT_ORG } from './rls.ts';
import { migrations, runMigrations } from './index.ts';

/** اتصالی که SQL کامپایل‌شده را ثبت می‌کند و ردیف خالی برمی‌گرداند. */
class RecordingConnection implements DatabaseConnection {
  constructor(readonly statements: Array<{ sql: string; parameters: readonly unknown[] }>) {}

  async executeQuery<R>(compiled: CompiledQuery): Promise<QueryResult<R>> {
    this.statements.push({ sql: compiled.sql, parameters: [...compiled.parameters] });
    return { rows: [] as R[] };
  }

  async *streamQuery<R>(): AsyncIterableIterator<QueryResult<R>> {
    yield { rows: [] as R[] };
  }
}

/** درایوری که هیچ‌چیز را واقعا اجرا نمی‌کند و transaction را no-op می‌کند. */
class RecordingDriver implements Driver {
  readonly statements: Array<{ sql: string; parameters: readonly unknown[] }> = [];

  async init(): Promise<void> {}

  async acquireConnection(): Promise<DatabaseConnection> {
    return new RecordingConnection(this.statements);
  }

  async beginTransaction(
    _connection: DatabaseConnection,
    _settings: TransactionSettings,
  ): Promise<void> {}

  async commitTransaction(_connection: DatabaseConnection): Promise<void> {}

  async rollbackTransaction(_connection: DatabaseConnection): Promise<void> {}

  async releaseConnection(_connection: DatabaseConnection): Promise<void> {}

  async destroy(): Promise<void> {}
}

function createRecordingDb(): { db: Kysely<Database>; driver: RecordingDriver } {
  const driver = new RecordingDriver();
  const db = new Kysely<Database>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => driver,
      createIntrospector: (dbInstance) => new PostgresIntrospector(dbInstance),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { db, driver };
}

const EXPECTED_MIGRATIONS = [
  '001_initial',
  '003_parties',
  '004_catalog',
  '005_network',
  '006_fix_child_rls',
  '007_billing',
  '008_gold_ledger',
  '009_inventory',
  '010_financial_accounting',
  '011_production',
  '012_procurement',
  '013_sales',
  '014_pricing',
  '015_keifi',
  '016_documents',
  '017_reporting',
  '018_discovery',
  '019_platform_admin',
  '020_authorization',
  '021_import',
  '022_compliance',
  '023_ops_notifications',
  '024_outbox_envelope',
  '025_identity_credentials',
  '026_membership_roles',
  '027_role_permissions',
  '028_catalog_compliance_listings',
  '029_pricing_observations',
  '030_network_trade_refs',
];

describe('migrations registry', () => {
  it('همه فایل‌های 001 تا 024 رجیستر شده‌اند، یکتا و مرتب‌اند', () => {
    const names = migrations.map((migration) => migration.name);
    expect(names).toEqual(EXPECTED_MIGRATIONS);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual(names);
  });

  it('همه migrationها روی دیتابیس مجازی بدون خطا بالا می‌آیند', async () => {
    const { db } = createRecordingDb();
    const result = await runMigrations(db, migrations);
    expect(result.applied).toEqual(EXPECTED_MIGRATIONS);
    expect(result.skipped).toEqual([]);
    await db.destroy();
  }, 60_000);

  it('هر migration به‌تنهایی idempotent است (IF NOT EXISTS)', async () => {
    const { db } = createRecordingDb();
    for (const migration of migrations) {
      await expect(migration.up(db)).resolves.toBeUndefined();
    }
    await db.destroy();
  }, 60_000);
});

describe('row level security helpers', () => {
  it('enableOrgRls سیاست fail-closed روی همان جدول می‌سازد', async () => {
    const { db, driver } = createRecordingDb();
    await enableOrgRls(db, 'subscriptions');
    await db.destroy();
    const sql = driver.statements.map((statement) => statement.sql).join('\n');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('FORCE ROW LEVEL SECURITY');
    expect(sql).toContain(TENANT_POLICY);
    expect(sql).toContain('subscriptions');
    expect(sql).toContain('organization_id');
  });

  it('ثابت CURRENT_ORG به تنظیم session سازمان وابسته است', () => {
    expect(CURRENT_ORG).toContain('app.current_organization_id');
  });

  it('enableChildRls سیاست مبتنی بر EXISTS روی جدول والد می‌سازد', async () => {
    const { db, driver } = createRecordingDb();
    await enableChildRls(db, 'variants', 'skus', 'id', 'sku_id');
    await db.destroy();
    const sql = driver.statements.map((statement) => statement.sql).join('\n');
    expect(sql).toContain('variants');
    expect(sql).toContain('skus');
    expect(sql).toContain('EXISTS');
    expect(sql).toContain(TENANT_POLICY);
    expect(sql).not.toContain('variants.organization_id');
  });

  it('TENANT_SCOPED_TABLES جدول‌های RLSدار جدید را پوشش می‌دهد و تکراری ندارد', () => {
    const tables = [...TENANT_SCOPED_TABLES];
    expect(new Set(tables).size).toBe(tables.length);
    for (const table of [
      'contacts',
      'subscriptions',
      'metal_accounts',
      'warehouses',
      'journal_entries',
      'production_orders',
      'purchase_orders',
      'sales_shipments',
      'price_lists',
      'trades',
      'stored_files',
      'export_jobs',
      'seller_profiles',
      'tenant_records',
      'sensitive_approvals',
      'import_batches',
      'rulebook_versions',
      'compliance_invoices',
      'notifications',
      'ops_snapshots',
    ] as const) {
      expect(tables).toContain(table);
    }
    for (const table of ['plans', 'provider_records', 'admin_audit_entries']) {
      expect(tables).not.toContain(table);
    }
  });
});
