/**
 * @jip/database — جدول‌های تولید (011): سفارش، BOM، routing، کارگاه، استادکار، QC.
 *
 * این تایپ‌ها از schema.ts جدا شده‌اند تا حد ۶۰۰ خط هر فایل (line gate) رعایت شود.
 * از طریق tables/index.ts و schema.ts دوباره export می‌شوند؛ مسیر import موجود
 * (../schema.ts) برای migrationها و client بدون تغییر مانده است.
 */

import type { Generated } from 'kysely';

/** جدول سفارش‌های تولید. */
export interface ProductionOrdersTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  product_id: string;
  quantity: string;
  status: Generated<string>;
  requested_date: Date;
  promised_date: Date | null;
  priority: Generated<string>;
  notes: string | null;
  bom_version_id: string | null;
  routing_version_id: string | null;
  released_at: Date | null;
  closed_at: Date | null;
  cancel_reason: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول نسخه‌های BOM. */
export interface BomsTable {
  id: Generated<string>;
  organization_id: string;
  product_id: string;
  version: number;
  components: unknown;
  valid_from: Generated<Date>;
  valid_to: Date | null;
  created_at: Generated<Date>;
  created_by: string;
}

/** جدول نسخه‌های routing. */
export interface RoutingsTable {
  id: Generated<string>;
  organization_id: string;
  product_id: string;
  version: number;
  operations: unknown;
  valid_from: Generated<Date>;
  valid_to: Date | null;
  created_at: Generated<Date>;
  created_by: string;
}

/** جدول سفارش‌کارها. */
export interface WorkOrdersTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  production_order_id: string;
  status: Generated<string>;
  operations: unknown;
  cancel_reason: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول job ticketها. */
export interface JobTicketsTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  work_order_id: string;
  production_order_id: string;
  karigar_id: string;
  status: Generated<string>;
  lines: unknown;
  closed_at: Date | null;
  close_reason: string | null;
  cancel_reason: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول تراکنش‌های مواد (append-only). */
export interface MaterialTransactionsTable {
  id: Generated<string>;
  organization_id: string;
  job_ticket_id: string;
  line_id: string;
  material_id: string;
  type: string;
  quantity: string;
  actor_id: string;
  occurred_at: Generated<Date>;
  created_at: Generated<Date>;
  idempotency_key: string;
}

/** جدول استادکاران/پیمانکاران. */
export interface KarigarsTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  name: string;
  type: string;
  phone: string | null;
  skills: unknown;
  rates: unknown;
  active: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول رکوردهای QC. */
export interface QcRecordsTable {
  id: Generated<string>;
  organization_id: string;
  work_order_id: string;
  quantity: string;
  disposition: string;
  notes: string | null;
  inspected_by: string;
  inspected_at: Generated<Date>;
}

/** جدول رسیدهای کالای ساخته‌شده. */
export interface FinishedGoodsReceiptsTable {
  id: Generated<string>;
  organization_id: string;
  work_order_id: string;
  qc_record_id: string;
  quantity: string;
  posted_by: string;
  posted_at: Generated<Date>;
  idempotency_key: string | null;
}

/** جدول حسابرسی تولید (زنجیره hash). */
export interface ProductionAuditEntriesTable {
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


/** Immutable costing snapshots attached to production orders. */
export interface ProductionCostSnapshotsTable {
  id: string;
  organization_id: string;
  production_order_id: string;
  method: string;
  lines: unknown;
  totals_rial: unknown;
  total_rial: string;
  actor_id: string;
  created_at: Date;
}
