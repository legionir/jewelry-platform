/**
 * @jip/database — جدول‌های billing (007): پلن/اشتراک/فاکتور/پرداخت.
 *
 * این تایپ‌ها از schema.ts جدا شده‌اند تا حد ۶۰۰ خط هر فایل (line gate) رعایت شود.
 * از طریق tables/index.ts و schema.ts دوباره export می‌شوند؛ مسیر import موجود
 * (../schema.ts) برای migrationها و client بدون تغییر مانده است.
 */

import type { Generated } from 'kysely';

/** جدول پلن‌های اشتراک (سطح پلتفرم؛ بدون سازمان). */
export interface PlansTable {
  id: Generated<string>;
  code: string;
  name: string;
  price_rial: number;
  billing_cycle: string;
  trial_days: Generated<number>;
  is_active: Generated<boolean>;
  features: unknown;
  limits: unknown;
  /** قیمت زمان‌بندی‌شده در انتظار اعمال (NULL = بدون زمان‌بندی فعال). */
  pending_price_rial: Generated<number | null>;
  /** لحظهٔ اعتبار قیمت زمان‌بندی‌شده. */
  price_effective_at: Generated<Date | null>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول اشتراک سازمان‌ها. */
export interface SubscriptionsTable {
  id: Generated<string>;
  organization_id: string;
  plan_id: string;
  status: string;
  started_at: Date | null;
  current_period_start: Date | null;
  current_period_end: Date | null;
  trial_ends_at: Date | null;
  grace_ends_at: Date | null;
  canceled_at: Date | null;
  suspended_at: Date | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول فاکتورهای اشتراک. */
export interface InvoicesTable {
  id: Generated<string>;
  organization_id: string;
  subscription_id: string;
  number: string;
  amount_rial: number;
  status: Generated<string>;
  issued_at: Date | null;
  due_at: Date | null;
  paid_at: Date | null;
  payment_id: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول پرداخت‌های درگاه. */
export interface PaymentsTable {
  id: Generated<string>;
  invoice_id: string;
  amount_rial: number;
  status: string;
  gateway_ref: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}
