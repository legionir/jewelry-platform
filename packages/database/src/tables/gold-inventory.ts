/**
 * @jip/database — جدول‌های دفتر طلا و موجودی (009-008): حساب فلز، حرکت فلز، انبار.
 *
 * این تایپ‌ها از schema.ts جدا شده‌اند تا حد ۶۰۰ خط هر فایل (line gate) رعایت شود.
 * از طریق tables/index.ts و schema.ts دوباره export می‌شوند؛ مسیر import موجود
 * (../schema.ts) برای migrationها و client بدون تغییر مانده است.
 */

import type { Generated } from 'kysely';

/** جدول حساب‌های فلز. */
export interface MetalAccountsTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  name: string;
  metal: string;
  fineness: number;
  is_active: Generated<boolean>;
  created_at: Generated<Date>;
}

/** جدول حرکات فلز (append-only). */
export interface MetalMovementsTable {
  id: Generated<string>;
  organization_id: string;
  account_id: string;
  direction: string;
  weight_g: string;
  fineness: number;
  fine_gold_equivalent_g: string;
  reason: string;
  reference_type: string;
  reference_id: string | null;
  idempotency_key: string | null;
  reversal_of_id: string | null;
  posted_at: Generated<Date>;
  posted_by: string;
  created_at: Generated<Date>;
}

/** جدول انبارها. */
export interface WarehousesTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  name: string;
  is_active: Generated<boolean>;
  created_at: Generated<Date>;
}

/** جدول موقعیت‌های انبار (فرزند warehouse). */
export interface LocationsTable {
  id: Generated<string>;
  warehouse_id: string;
  code: string;
  name: string;
  created_at: Generated<Date>;
}

/** جدول لات‌های موجودی. */
export interface LotsTable {
  id: Generated<string>;
  organization_id: string;
  source_type: string;
  source_id: string;
  location_id: string;
  weight_g: string;
  fineness: number;
  created_at: Generated<Date>;
}

/** جدول رزروهای موجودی. */
export interface ReservationsTable {
  id: Generated<string>;
  organization_id: string;
  lot_id: string;
  weight_g: string;
  reference_type: string;
  reference_id: string;
  status: Generated<string>;
  created_at: Generated<Date>;
}

/** جدول حرکات انبار (append-only). */
export interface StockMovementsTable {
  id: Generated<string>;
  organization_id: string;
  lot_id: string;
  location_id: string;
  direction: string;
  weight_g: string;
  reason: string;
  reference_type: string;
  reference_id: string;
  reversal_of_id: string | null;
  posted_at: Generated<Date>;
  posted_by: string;
  created_at: Generated<Date>;
}
