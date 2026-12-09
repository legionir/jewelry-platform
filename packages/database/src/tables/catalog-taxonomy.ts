/**
 * @jip/database — جدول‌های taxonomy کاتالوگ (031): برند و دسته‌بندی.
 *
 * این تایپ‌ها از schema.ts جدا شده‌اند تا حد ۶۰۰ خط هر فایل (line gate) رعایت شود.
 * از طریق tables/index.ts و schema.ts دوباره export می‌شوند؛ مسیر import موجود
 * (../schema.ts) برای migrationها و client بدون تغییر مانده است.
 */

import type { Generated } from 'kysely';

/** جدول برندهای کاتالوگ (tenant-scoped). هر برند چند دسته‌بندی دارد. */
export interface BrandsTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: Generated<Date>;
}

/** جدول دسته‌بندی‌های کاتالوگ (tenant-scoped). هر محصول دقیقاً یک دسته‌بندی دارد. */
export interface CategoriesTable {
  id: Generated<string>;
  organization_id: string;
  brand_id: string;
  code: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: Generated<Date>;
}
