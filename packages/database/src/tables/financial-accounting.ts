/**
 * @jip/database — جدول‌های حسابداری مالی (010): حساب‌ها، روزنامه، طرف‌حساب، صندوق، دوره مالی.
 *
 * این تایپ‌ها از schema.ts جدا شده‌اند تا حد ۶۰۰ خط هر فایل (line gate) رعایت شود.
 * از طریق tables/index.ts و schema.ts دوباره export می‌شوند؛ مسیر import موجود
 * (../schema.ts) برای migrationها و client بدون تغییر مانده است.
 */

import type { Generated } from 'kysely';

/** جدول حساب‌های دفتری. */
export interface AccountsTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  name: string;
  type: string;
  parent_account_id: string | null;
  is_active: Generated<boolean>;
  created_at: Generated<Date>;
}

/** جدول اسناد روزنامه. */
export interface JournalEntriesTable {
  id: Generated<string>;
  organization_id: string;
  number: string;
  date: Date;
  description: string;
  status: Generated<string>;
  reversal_of_id: string | null;
  posted_at: Date | null;
  posted_by: string | null;
  created_at: Generated<Date>;
}

/** جدول آرتیکل‌های سند روزنامه (فرزند journal_entries). */
export interface JournalLinesTable {
  id: Generated<string>;
  journal_entry_id: string;
  account_id: string;
  direction: string;
  amount_rial: number;
  description: Generated<string>;
  party_id: string | null;
}

/** جدول دفتر طرف‌حساب. */
export interface PartyLedgerEntriesTable {
  id: Generated<string>;
  organization_id: string;
  party_id: string;
  journal_entry_id: string;
  direction: string;
  amount_rial: number;
  description: Generated<string>;
  posted_at: Generated<Date>;
}

/** جدول رسیدهای صندوق. */
export interface FaReceiptsTable {
  id: Generated<string>;
  organization_id: string;
  party_id: string;
  amount_rial: number;
  method: string;
  cheque_number: string | null;
  cheque_due_date: Date | null;
  cheque_status: string | null;
  journal_entry_id: string;
  posted_at: Generated<Date>;
  created_at: Generated<Date>;
}

/** جدول پرداخت‌های صندوق. */
export interface FaPaymentsTable {
  id: Generated<string>;
  organization_id: string;
  party_id: string;
  amount_rial: number;
  method: string;
  cheque_number: string | null;
  cheque_due_date: Date | null;
  cheque_status: string | null;
  journal_entry_id: string;
  posted_at: Generated<Date>;
  created_at: Generated<Date>;
}

/** جدول دوره‌های مالی. */
export interface FiscalPeriodsTable {
  id: Generated<string>;
  organization_id: string;
  fiscal_year: number;
  sequence: number;
  label: string;
  start_date: Date;
  end_date: Date;
  status: Generated<string>;
  carry_forward: unknown | null;
  closed_at: Date | null;
  closed_by: string | null;
  created_at: Generated<Date>;
}

/** جدول شمارش‌های مغایرت‌گیری. */
export interface ReconciliationCountsTable {
  id: Generated<string>;
  organization_id: string;
  account_id: string;
  ledger_amount_rial: number;
  physical_amount_rial: number;
  status: string;
  adjustment_id: string | null;
  counted_by: string;
  witnessed_by: string;
  counted_at: Generated<Date>;
}

/** جدول تعدیلات مغایرت. */
export interface ReconciliationAdjustmentsTable {
  id: Generated<string>;
  organization_id: string;
  count_id: string;
  journal_entry_id: string;
  amount_rial: number;
  reason: string;
  approved_by: string;
  created_at: Generated<Date>;
}

/** جدول بازبینی‌های اسناد. */
export interface JournalReviewsTable {
  id: Generated<string>;
  organization_id: string;
  journal_entry_id: string;
  reviewer_id: string;
  decision: string;
  comment: string | null;
  reviewed_at: Generated<Date>;
  audit_entry_id: string;
}

/** جدول رویدادهای حسابرسی مالی (زنجیره hash). */
export interface FaAuditEntriesTable {
  id: Generated<string>;
  organization_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  actor_id: string;
  occurred_at: Generated<Date>;
  details: unknown;
  previous_hash: string | null;
  hash: string;
}

/** جدول idempotency ثبت‌های اتمیک بین‌دامنه‌ای (046). */
export interface AtomicPostingsTable {
  id: Generated<string>;
  organization_id: string;
  idempotency_key: string;
  kind: string;
  status: Generated<string>;
  result: unknown | null;
  created_at: Generated<Date>;
  completed_at: Date | null;
}

/** جدول سربرگ تسویه‌نامه‌های طرف‌حساب (046). */
export interface SettlementsTable {
  id: Generated<string>;
  organization_id: string;
  number: string;
  party_id: string;
  date: string;
  method: string;
  amount_rial: string;
  description: Generated<string>;
  journal_entry_id: string;
  metal_movement_id: string | null;
  stock_movement_id: string | null;
  posted_by: string;
  created_at: Generated<Date>;
}

/** جدول سفارش‌های مصرف‌کننده (047). */
export interface ConsumerOrdersTable {
  id: Generated<string>;
  organization_id: string;
  consumer_id: string;
  number: string;
  seller_org_id: string;
  status: Generated<string>;
  items: unknown;
  total_rial: string;
  note: Generated<string>;
  payment_method: string | null;
  payment_ref: string | null;
  paid_at: Date | null;
  fulfilled_at: Date | null;
  cancelled_at: Date | null;
  cancel_reason: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}
