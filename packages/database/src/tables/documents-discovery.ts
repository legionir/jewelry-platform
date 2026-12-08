/**
 * @jip/database — جدول‌های سند و کشف (016 تا 018): template سند، فایل، export، seller، inquiry.
 *
 * این تایپ‌ها از schema.ts جدا شده‌اند تا حد ۶۰۰ خط هر فایل (line gate) رعایت شود.
 * از طریق tables/index.ts و schema.ts دوباره export می‌شوند؛ مسیر import موجود
 * (../schema.ts) برای migrationها و client بدون تغییر مانده است.
 */

import type { Generated } from 'kysely';

/** جدول templateهای سند. */
export interface DocumentTemplatesTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  name: string;
  is_active: Generated<boolean>;
  created_at: Generated<Date>;
}

/** جدول نسخه‌های template سند. */
export interface DocumentTemplateVersionsTable {
  id: Generated<string>;
  organization_id: string;
  template_id: string;
  version: number;
  schema: string;
  effective_from: Generated<Date>;
  effective_to: Date | null;
  created_at: Generated<Date>;
}

/** جدول فایل‌های ذخیره‌شده. */
export interface StoredFilesTable {
  id: Generated<string>;
  organization_id: string;
  owner_type: string;
  owner_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: bigint;
  storage_key: string;
  checksum: string;
  template_id: string | null;
  template_version: number | null;
  idempotency_key: string | null;
  uploaded_by: string | null;
  uploaded_at: Generated<Date>;
  is_private: Generated<boolean>;
}

/** جدول jobهای export گزارش. */
export interface ExportJobsTable {
  id: Generated<string>;
  organization_id: string;
  report_code: string;
  params: unknown;
  format: string;
  status: Generated<string>;
  columns: unknown;
  row_count: Generated<number>;
  content_base64: string | null;
  error: string | null;
  idempotency_key: string | null;
  created_at: Generated<Date>;
  finished_at: Date | null;
}

/** جدول پروفایل فروشندگان (کلید: سازمان). */
export interface SellerProfilesTable {
  organization_id: string;
  display_name: string;
  city: Generated<string>;
  bio: Generated<string>;
  capabilities: unknown;
  verified: Generated<boolean>;
  updated_at: Generated<Date>;
}

/** جدول استعلام‌های مصرف‌کننده (ایزولاسیون در application). */
export interface InquiriesTable {
  id: Generated<string>;
  seller_organization_id: string;
  consumer_key: string;
  listing_ref: string | null;
  message: string;
  contact: string;
  consent_given: boolean;
  status: Generated<string>;
  created_at: Generated<Date>;
  due_at: Date;
  answered_at: Date | null;
  answer_message: string | null;
  closed_at: Date | null;
}

/** جدول علاقه‌مندی‌های مصرف‌کننده (ایزولاسیون در application). */
export interface FavoritesTable {
  id: Generated<string>;
  consumer_key: string;
  kind: string;
  ref_id: string;
  created_at: Generated<Date>;
}

/** جدول گزارش‌های moderation (سطح پلتفرم). */
export interface ModerationReportsTable {
  id: Generated<string>;
  target_type: string;
  target_org_id: string;
  target_id: string;
  reason: string;
  reporter_contact: string | null;
  status: Generated<string>;
  created_at: Generated<Date>;
  reviewed_at: Date | null;
}
