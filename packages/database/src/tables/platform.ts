/**
 * @jip/database — جدول‌های پلتفرم (019 تا 023): ادمین، authorization، import، compliance، ops.
 *
 * این تایپ‌ها از schema.ts جدا شده‌اند تا حد ۶۰۰ خط هر فایل (line gate) رعایت شود.
 * از طریق tables/index.ts و schema.ts دوباره export می‌شوند؛ مسیر import موجود
 * (../schema.ts) برای migrationها و client بدون تغییر مانده است.
 */

import type { Generated } from 'kysely';

/** جدول رکوردهای مستأجر (سطح پلتفرم ولی سازمان‌محور؛ RLSدار). */
export interface TenantRecordsTable {
  organization_id: string;
  name: string;
  plan_code: Generated<string>;
  status: Generated<string>;
  suspend_reason: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول تیکت‌های پشتیبانی سازمان. */
export interface SupportTicketsTable {
  id: Generated<string>;
  organization_id: string;
  subject: string;
  message: string;
  priority: Generated<string>;
  status: Generated<string>;
  assignee: string | null;
  resolution: string | null;
  trail: unknown;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول وضعیت ارائه‌دهندگان (سطح پلتفرم؛ بدون RLS). */
export interface ProviderRecordsTable {
  kind: string;
  status: Generated<string>;
  latency_ms: number | null;
  message: string | null;
  mode: Generated<string>;
  history: unknown;
  updated_at: Generated<Date>;
}

/** جدول حسابرسی ادمین (سطح پلتفرم؛ بدون RLS). */
export interface AdminAuditEntriesTable {
  id: Generated<string>;
  at: Generated<Date>;
  actor_org: string;
  action: string;
  target: string | null;
  detail: string | null;
}

/** جدول تأییدهای حساس دومرحله‌ای. */
export interface SensitiveApprovalsTable {
  id: Generated<string>;
  organization_id: string;
  action: string;
  payload: unknown;
  requested_by: string;
  requested_at: Date;
  expires_at: Date;
  status: Generated<string>;
  decided_by: string | null;
  decided_at: Date | null;
  reason: string | null;
}

/** جدول بچ‌های ورود اطلاعات. */
export interface ImportBatchesTable {
  batch_id: string;
  organization_id: string;
  status: string;
  format: string;
  created_at: Generated<Date>;
  dry_run_report: unknown | null;
  commit_progress: unknown | null;
  reconciliation_report: unknown | null;
}

/** جدول نگاشت‌های ستون ورود اطلاعات. */
export interface ImportMappingsTable {
  id: Generated<string>;
  organization_id: string;
  name: string;
  format: string;
  column_map: unknown;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول نسخه‌های rulebook (immutable؛ فعال‌سازی فقط effective_from). */
export interface RulebookVersionsTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  version: number;
  content: string;
  status: Generated<string>;
  effective_from: Date | null;
  created_by_user_id: string;
  created_at: Generated<Date>;
}

/** جدول فاکتورهای compliance. */
export interface ComplianceInvoicesTable {
  id: Generated<string>;
  organization_id: string;
  invoice_number: string | null;
  status: Generated<string>;
  total_amount: string;
  created_by_user_id: string;
  created_at: Generated<Date>;
  issued_at: Date | null;
}

/** جدول اقلام فاکتور compliance (فرزند compliance_invoices). */
export interface ComplianceInvoiceItemsTable {
  id: Generated<string>;
  invoice_id: string;
  sku_id: string;
  weight_g: string;
  fineness: number;
  rate_snapshot: string;
  wage_amount: string;
  tax_amount: string;
  line_total: string;
}

/** جدول snapshotهای ops (organization_id تهی یعنی سطح پلتفرم). */
export interface OpsSnapshotsTable {
  id: Generated<string>;
  organization_id: string | null;
  description: string;
  data: unknown;
  created_at: Generated<Date>;
}

/** جدول اعلان‌ها (همیشه سازمان‌محور). */
export interface NotificationsTable {
  id: Generated<string>;
  organization_id: string;
  user_id: string | null;
  type: string;
  title: string;
  body: string;
  data: unknown;
  read_at: Date | null;
  created_at: Generated<Date>;
}

/** جدول نقش‌های چندگانه عضویت با scope (026). */
export interface MembershipRolesTable {
  id: Generated<string>;
  membership_id: string;
  organization_id: string;
  role_code: string;
  scope_type: Generated<string>;
  scope_id: string | null;
  assigned_by: string | null;
  assigned_at: Generated<Date>;
  revoked_at: Date | null;
}

/** جدول نگاشت قابل‌تنظیم نقش به مجوز (027). پیش‌فرض پلتفرم در seed نسخه‌دار کد. */
export interface RolePermissionsTable {
  id: Generated<string>;
  organization_id: string;
  role_code: string;
  permission_code: string;
  resource_scope: Generated<string>;
  effect: Generated<string>;
  seed_version: Generated<number>;
  updated_by: string | null;
  updated_at: Generated<Date>;
}
