/**
 * @jip/database — جداول financial-accounting (دفتر روزنامه دوبل + طرف‌حساب +
 * دریافت/پرداخت + دوره مالی + مغایرت‌گیری + بازبینی).
 *
 * مبالغ ریالی integer/BIGINT؛ تاریخ‌های دامنه ISO string. خطوط روزنامه در
 * جدول جدا (query روی debit/credit) و فقط journal_entries درج/بازنویسی محدود.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import { enableChildRls, enableOrgRls } from './rls.ts';
import type { Migration } from './runner.ts';

export const migration: Migration = {
  name: '010_financial_accounting',
  async up(db: Kysely<Database>): Promise<void> {
    await db.schema.createTable('accounts').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('code', 'text', (c) => c.notNull())
      .addColumn('name', 'text', (c) => c.notNull())
      .addColumn('type', 'text', (c) => c.notNull())
      .addColumn('parent_account_id', 'uuid')
      .addColumn('is_active', 'boolean', (c) => c.notNull().defaultTo(true))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('accounts_org_code_unique', ['organization_id', 'code'])
      .addCheckConstraint('accounts_type_check', sql.raw("type IN ('asset', 'liability', 'equity', 'revenue', 'expense')"))
      .execute();

    await db.schema.createTable('journal_entries').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('number', 'text', (c) => c.notNull())
      .addColumn('date', 'date', (c) => c.notNull())
      .addColumn('description', 'text', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('draft'))
      .addColumn('reversal_of_id', 'uuid')
      .addColumn('posted_at', 'timestamptz')
      .addColumn('posted_by', 'uuid')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('journal_entries_org_number_unique', ['organization_id', 'number'])
      .addCheckConstraint('journal_entries_status_check', sql.raw("status IN ('draft', 'posted', 'reversed')"))
      .execute();

    await db.schema.createTable('journal_lines').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('journal_entry_id', 'uuid', (c) => c.notNull())
      .addColumn('account_id', 'uuid', (c) => c.notNull())
      .addColumn('direction', 'text', (c) => c.notNull())
      .addColumn('amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('description', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('party_id', 'uuid')
      .addCheckConstraint('journal_lines_direction_check', sql.raw("direction IN ('debit', 'credit')"))
      .execute();

    await db.schema.createTable('party_ledger_entries').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('party_id', 'uuid', (c) => c.notNull())
      .addColumn('journal_entry_id', 'uuid', (c) => c.notNull())
      .addColumn('direction', 'text', (c) => c.notNull())
      .addColumn('amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('description', 'text', (c) => c.notNull().defaultTo(''))
      .addColumn('posted_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('party_ledger_direction_check', sql.raw("direction IN ('debit', 'credit')"))
      .execute();

    await db.schema.createTable('fa_receipts').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('party_id', 'uuid', (c) => c.notNull())
      .addColumn('amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('method', 'text', (c) => c.notNull())
      .addColumn('cheque_number', 'text')
      .addColumn('cheque_due_date', 'date')
      .addColumn('cheque_status', 'text')
      .addColumn('journal_entry_id', 'uuid', (c) => c.notNull())
      .addColumn('posted_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('fa_receipts_method_check', sql.raw("method IN ('cash', 'bank', 'cheque')"))
      .execute();

    await db.schema.createTable('fa_payments').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('party_id', 'uuid', (c) => c.notNull())
      .addColumn('amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('method', 'text', (c) => c.notNull())
      .addColumn('cheque_number', 'text')
      .addColumn('cheque_due_date', 'date')
      .addColumn('cheque_status', 'text')
      .addColumn('journal_entry_id', 'uuid', (c) => c.notNull())
      .addColumn('posted_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('fa_payments_method_check', sql.raw("method IN ('cash', 'bank', 'cheque')"))
      .execute();

    await db.schema.createTable('fiscal_periods').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('fiscal_year', 'integer', (c) => c.notNull())
      .addColumn('sequence', 'integer', (c) => c.notNull())
      .addColumn('label', 'text', (c) => c.notNull())
      .addColumn('start_date', 'date', (c) => c.notNull())
      .addColumn('end_date', 'date', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull().defaultTo('open'))
      .addColumn('carry_forward', 'jsonb')
      .addColumn('closed_at', 'timestamptz')
      .addColumn('closed_by', 'uuid')
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addUniqueConstraint('fiscal_periods_org_seq_unique', ['organization_id', 'sequence'])
      .addCheckConstraint('fiscal_periods_status_check', sql.raw("status IN ('open', 'closed')"))
      .execute();

    await db.schema.createTable('reconciliation_counts').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('account_id', 'uuid', (c) => c.notNull())
      .addColumn('ledger_amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('physical_amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('status', 'text', (c) => c.notNull())
      .addColumn('adjustment_id', 'uuid')
      .addColumn('counted_by', 'uuid', (c) => c.notNull())
      .addColumn('witnessed_by', 'uuid', (c) => c.notNull())
      .addColumn('counted_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addCheckConstraint('reconciliation_counts_status_check', sql.raw("status IN ('matched', 'variance')"))
      .execute();

    await db.schema.createTable('fa_audit_entries').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('action', 'text', (c) => c.notNull())
      .addColumn('entity_type', 'text', (c) => c.notNull())
      .addColumn('entity_id', 'text', (c) => c.notNull())
      .addColumn('actor_id', 'uuid', (c) => c.notNull())
      .addColumn('occurred_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('details', 'jsonb', (c) => c.notNull().defaultTo(sql.raw("'{}'::jsonb")))
      .addColumn('previous_hash', 'text')
      .addColumn('hash', 'text', (c) => c.notNull())
      .execute();

    await db.schema.createTable('journal_reviews').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('journal_entry_id', 'uuid', (c) => c.notNull())
      .addColumn('reviewer_id', 'uuid', (c) => c.notNull())
      .addColumn('decision', 'text', (c) => c.notNull())
      .addColumn('comment', 'text')
      .addColumn('reviewed_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .addColumn('audit_entry_id', 'uuid', (c) => c.notNull())
      .addCheckConstraint('journal_reviews_decision_check', sql.raw("decision IN ('approved', 'rejected', 'changes_requested')"))
      .execute();

    await db.schema.createTable('reconciliation_adjustments').ifNotExists()
      .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql.raw('gen_random_uuid()')))
      .addColumn('organization_id', 'uuid', (c) => c.notNull())
      .addColumn('count_id', 'uuid', (c) => c.notNull())
      .addColumn('journal_entry_id', 'uuid', (c) => c.notNull())
      .addColumn('amount_rial', 'bigint', (c) => c.notNull())
      .addColumn('reason', 'text', (c) => c.notNull())
      .addColumn('approved_by', 'uuid', (c) => c.notNull())
      .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql.raw('now()')))
      .execute();

    await db.schema.createIndex('journal_entries_org_idx').ifNotExists().on('journal_entries').column('organization_id').execute();
    await db.schema.createIndex('journal_lines_entry_idx').ifNotExists().on('journal_lines').column('journal_entry_id').execute();
    await db.schema.createIndex('party_ledger_party_idx').ifNotExists().on('party_ledger_entries').column('party_id').execute();

    await enableOrgRls(db, 'accounts');
    await enableOrgRls(db, 'journal_entries');
    await enableChildRls(db, 'journal_lines', 'journal_entries', 'id', 'journal_entry_id');
    await enableOrgRls(db, 'party_ledger_entries');
    await enableOrgRls(db, 'fa_receipts');
    await enableOrgRls(db, 'fa_payments');
    await enableOrgRls(db, 'fiscal_periods');
    await enableOrgRls(db, 'reconciliation_counts');
    await enableOrgRls(db, 'journal_reviews');
    await enableOrgRls(db, 'reconciliation_adjustments');
    await enableOrgRls(db, 'fa_audit_entries');
  },
};
