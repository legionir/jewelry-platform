/**
 * @jip/database — جدول‌های تجارت (012 تا 015): تدارکات، فروش، قیمت‌گذاری، کیفی.
 *
 * این تایپ‌ها از schema.ts جدا شده‌اند تا حد ۶۰۰ خط هر فایل (line gate) رعایت شود.
 * از طریق tables/index.ts و schema.ts دوباره export می‌شوند؛ مسیر import موجود
 * (../schema.ts) برای migrationها و client بدون تغییر مانده است.
 */

import type { Generated } from 'kysely';

/** جدول RFQها. */
export interface RfqsTable {
  id: Generated<string>;
  organization_id: string;
  source_organization_id: string;
  code: string;
  status: Generated<string>;
  requested_delivery_date: Date | null;
  notes: string | null;
  lines: unknown;
  created_at: Generated<Date>;
  submitted_at: Date | null;
  closed_at: Date | null;
  cancel_reason: string | null;
}

/** جدول پیش‌فاکتورها. */
export interface QuotationsTable {
  id: Generated<string>;
  organization_id: string;
  rfq_id: string;
  buyer_organization_id: string;
  code: string;
  status: Generated<string>;
  valid_until: Date | null;
  terms: string | null;
  lines: unknown;
  total_rial: Generated<number>;
  created_at: Generated<Date>;
  issued_at: Date | null;
  decided_at: Date | null;
  decision_note: string | null;
}

/** جدول سفارش‌های خرید. */
export interface PurchaseOrdersTable {
  id: Generated<string>;
  organization_id: string;
  supplier_organization_id: string;
  code: string;
  status: Generated<string>;
  source_quotation_id: string | null;
  source_rfq_id: string | null;
  expected_delivery_date: Date | null;
  notes: string | null;
  lines: unknown;
  total_rial: Generated<number>;
  version: Generated<number>;
  created_at: Generated<Date>;
  submitted_at: Date | null;
  accepted_at: Date | null;
  closed_at: Date | null;
  reject_reason: string | null;
  cancel_reason: string | null;
}

/** جدول رسیدهای خرید (فرزند purchase_orders). */
export interface PurchaseOrderReceiptsTable {
  id: Generated<string>;
  purchase_order_id: string;
  receipt_id: string;
  line_id: string;
  sku_id: string;
  quantity: string;
  unit_price_rial: number;
  total_rial: number;
  received_at: Generated<Date>;
  notes: string | null;
  source_receipt_id: string | null;
}

/** جدول درخواست‌های تغییر. */
export interface ChangeRequestsTable {
  id: Generated<string>;
  organization_id: string;
  purchase_order_id: string;
  reason: string;
  lines: unknown;
  status: Generated<string>;
  created_at: Generated<Date>;
  decided_at: Date | null;
  decision_note: string | null;
}

/** جدول سفارش‌های فروش (آینه سمت تأمین‌کننده). */
export interface SalesOrdersTable {
  id: Generated<string>;
  organization_id: string;
  buyer_organization_id: string;
  code: string;
  status: Generated<string>;
  source_purchase_order_id: string;
  source_quotation_id: string | null;
  source_rfq_id: string | null;
  lines: unknown;
  total_rial: Generated<number>;
  version: Generated<number>;
  created_at: Generated<Date>;
  submitted_at: Date | null;
  accepted_at: Date | null;
  closed_at: Date | null;
  reject_reason: string | null;
  cancel_reason: string | null;
}

/** جدول محموله‌های فروش. */
export interface SalesShipmentsTable {
  id: Generated<string>;
  organization_id: string;
  buyer_organization_id: string;
  sales_order_id: string;
  source_purchase_order_id: string;
  code: string;
  status: Generated<string>;
  lines: unknown;
  total_rial: Generated<number>;
  shipped_quantity: Generated<string>;
  returned_quantity: Generated<string>;
  version: Generated<number>;
  created_at: Generated<Date>;
  shipped_at: Date | null;
  closed_at: Date | null;
  dispute_reason: string | null;
  cancel_reason: string | null;
}

/** جدول مرجوعی‌های فروش (فرزند sales_shipments). */
export interface SalesReturnsTable {
  id: Generated<string>;
  shipment_id: string;
  sales_order_id: string;
  code: string;
  lines: unknown;
  total_rial: Generated<number>;
  reason: string;
  returned_at: Generated<Date>;
  version: Generated<number>;
}

/** جدول لیست‌های قیمت. */
export interface PriceListsTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  name: string;
  customer_organization_id: string | null;
  is_active: Generated<boolean>;
  version: Generated<number>;
  created_at: Generated<Date>;
}

/** جدول قواعد قیمت versioned. */
export interface PricingRulesTable {
  id: Generated<string>;
  organization_id: string;
  price_list_id: string;
  sku_id: string;
  unit_price_rial: string;
  effective_from: Generated<Date>;
  effective_to: Date | null;
  rule_version: Generated<number>;
  created_at: Generated<Date>;
}

/** جدول snapshotهای قیمت (immutable). */
export interface PriceSnapshotsTable {
  id: Generated<string>;
  organization_id: string;
  price_list_id: string;
  rule_id: string;
  rule_version: number;
  sku_id: string;
  unit_price_rial: string;
  snapshot_at: Generated<Date>;
  rate_observation_id: string | null;
}

/** جدول قالب‌های معامله کیفی. */
export interface TradeTemplatesTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  title: string;
  fields: unknown;
  active: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول معاملات کیفی. */
export interface TradesTable {
  id: Generated<string>;
  organization_id: string;
  template_id: string;
  title: string;
  declared_weight_g: string;
  declared_fineness: number;
  confirmed_weight_g: string | null;
  confirmed_fineness: number | null;
  status: Generated<string>;
  dispute_reason: string | null;
  created_by_user_id: string;
  counterparty_user_id: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول تحویل‌های کیفی. */
export interface DeliveriesTable {
  id: Generated<string>;
  organization_id: string;
  trade_id: string;
  weight_g: string;
  fineness: number;
  status: string;
  delivered_by_user_id: string;
  confirmed_by_user_id: string | null;
  created_at: Generated<Date>;
  confirmed_at: Date | null;
}

/** جدول تراکنش‌های POS. */
export interface PosTransactionsTable {
  id: Generated<string>;
  organization_id: string;
  type: string;
  total_amount: string;
  rate_snapshot: string;
  reference_document_id: string | null;
  items: unknown;
  created_by_user_id: string;
  created_at: Generated<Date>;
}

/** جدول سفارش‌های تعمیر/سفارشی. */
export interface RepairOrdersTable {
  id: Generated<string>;
  organization_id: string;
  kind: string;
  title: string;
  description: Generated<string>;
  weight_g: string;
  fineness: number;
  estimated_cost: string;
  status: Generated<string>;
  customer_id: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول شناسه انطباق محصول (028). صرف ثبت به معنی تأیید رسمی نیست. */
export interface ProductComplianceDataTable {
  id: Generated<string>;
  organization_id: string;
  sku_id: string;
  manufacturer_code: string;
  standard_mark: string | null;
  assay_reference: string | null;
  certificate_document_id: string | null;
  verified_source: string | null;
  verified_at: Date | null;
  status: Generated<string>;
}

/** جدول آگهی‌های عمومی انتشار (028). انتشار نیازمند consent مالک داده است. */
export interface PublicListingsTable {
  id: Generated<string>;
  organization_id: string;
  sku_id: string;
  visibility: Generated<string>;
  published_at: Date | null;
  unpublished_at: Date | null;
  public_description: string | null;
  display_price_snapshot_id: string | null;
  stock_visibility: Generated<string>;
  contact_mode: Generated<string>;
  consent_given_by: string | null;
  consent_given_at: Date | null;
}

/** جدول مشاهدات نرخ (029). مبلغ numeric؛ نرخ عمومی organization_id تهی دارد. */
export interface RateObservationsTable {
  id: Generated<string>;
  organization_id: string | null;
  metal_code: string;
  fineness_basis: number;
  price_per_gram_rial: string;
  source_code: string;
  observed_at: Generated<Date>;
  valid_from: Generated<Date>;
  valid_until: Date | null;
  approved_by: string | null;
  status: Generated<string>;
}

/** جدول ارجاع‌های تجاری (030). فقط ارجاع و وضعیت تطبیق. */
export interface TradeReferencesTable {
  id: Generated<string>;
  organization_id: string;
  seller_organization_id: string;
  buyer_organization_id: string;
  source_document_type: string;
  source_document_id: string;
  counter_document_ref: string | null;
  correlation_id: string;
  status: Generated<string>;
  created_at: Generated<Date>;
}
