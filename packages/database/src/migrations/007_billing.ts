/**
 * @jip/database — جداول billing (پلن/اشتراک/فاکتور/پرداخت).
 *
 * مبالغ ریالی integer و BIGINT هستند (هرگز float). features/limits پلن
 * snapshot داخل ردیف (jsonb) است چون بخشی از قرارداد نسخه پلن محسوب می‌شود.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableChildRls, enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

const TABLES = ['plans', 'subscriptions', 'invoices', 'payments'] as const;

export const migration: Migration = {
  name: '007_billing',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('plans').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('price_rial', 'bigint', (c) => c.notNull())
      .addColumn('billing_cycle', 'text', (c) => c.notNull())
      .addColumn('trial_days', 'integer', (c) => c.notNull().defaultTo(0))
      .addColumn('is_active', 'boolean', (c) => c.notNull().defaultTo(true))
      .addColumn('features', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'[]'::jsonb")))
      .addColumn('limits', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'{}'::jsonb")))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('plans_code_unique', ['code'])
      .addCheckConstraint('plans_cycle_check', sql.raw("billing_cycle IN ('monthly', 'yearly')"))
      .execute();

    await db.schema.createTable('subscriptions').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('plan_id', 'uuid', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull())
      .addColumn('started_at', 'timestamptz')
      .addColumn('current_period_start', 'timestamptz')
      .addColumn('current_period_end', 'timestamptz')
      .addColumn('trial_ends_at', 'timestamptz')
      .addColumn('grace_ends_at', 'timestamptz')
      .addColumn('canceled_at', 'timestamptz')
      .addColumn('suspended_at', 'timestamptz')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('subscriptions_org_unique', ['organization_id'])
      .addCheckConstraint(
        'subscriptions_status_check',
        sql.raw("status IN ('trial', 'active', 'past_due', 'grace', 'suspended', 'canceled', 'expired')"),
      )
      .execute();

    await db.schema.createTable('invoices').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('subscription_id', 'uuid', (c) => c.notNull())
      .addColumn('number', 'text', (c) => c.notNull())
      .addColumn('amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('issued_at', 'timestamptz')
      .addColumn('due_at', 'timestamptz')
      .addColumn('paid_at', 'timestamptz')
      .addColumn('payment_id', 'uuid')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('invoices_number_unique', ['number'])
      .addCheckConstraint(
        'invoices_status_check',
        sql.raw("status IN ('draft', 'issued', 'paid', 'void', 'overdue')"),
      )
      .execute();

    await db.schema.createTable('payments').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('invoice_id', 'uuid', (c) => c.notNull())
      .addColumn('amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull())
      .addColumn('gateway_ref', 'text', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint(
        'payments_status_check',
        sql.raw("status IN ('initiated', 'succeeded', 'failed', 'refunded')"),
      )
      .execute();

    await db.schema.createIndex('subscriptions_org_idx').ifNotExists().on('subscriptions').column('organization_id').execute();
    await db.schema.createIndex('invoices_org_idx').ifNotExists().on('invoices').column('organization_id').execute();
    await db.schema.createIndex('invoices_subscription_idx').ifNotExists().on('invoices').column('subscription_id').execute();
    await db.schema.createIndex('payments_invoice_idx').ifNotExists().on('payments').column('invoice_id').execute();
    await db.schema.createIndex('payments_gateway_ref_idx').ifNotExists().on('payments').column('gateway_ref').execute();

    for (const table of TABLES) {
      if (table === 'plans' || table === 'payments') continue;
      await enableOrgRls(db, table);
    }
    await enableChildRls(db, 'payments', 'invoices', 'id', 'invoice_id');
  },
};
