/**
 * @jip/database — تعریف تایپ اسکیمای پایگاه‌داده برای Kysely.
 *
 * این فایل فقط «تایپ» جداول فاز 3 را توصیف می‌کند؛ DDL واقعی در
 * `src/migrations/001_initial.ts` نگهداری می‌شود و باید با این فایل هم‌خوان بماند.
 *
 * قراردادها:
 * - کلیدهای `Generated` فقط توسط پایگاه‌داده تولید می‌شوند (insert/update نمی‌شوند).
 * - ستون‌های nullable به‌صورت اختیاری (`?`) مدل شده‌اند.
 * - `jsonb` با تایپ `unknown` مدل شده تا اعتبارسنجی payload در لایه دامنه انجام شود.
 */

import type { Generated } from 'kysely';
import type {
  AccountsTable,
  AtomicPostingsTable,
  ConsumerOrdersTable,
  AdminAuditEntriesTable,
  BomsTable,
  BrandsTable,
  CategoriesTable,
  ChangeRequestsTable,
  ComplianceInvoiceItemsTable,
  ComplianceInvoicesTable,
  DeliveriesTable,
  DocumentTemplateVersionsTable,
  DocumentTemplatesTable,
  ExportJobsTable,
  FaAuditEntriesTable,
  FaPaymentsTable,
  FaReceiptsTable,
  FavoritesTable,
  FinishedGoodsReceiptsTable,
  FiscalPeriodsTable,
  ImportBatchesTable,
  ImportMappingsTable,
  InquiriesTable,
  InvoicesTable,
  JournalEntriesTable,
  JournalLinesTable,
  JournalReviewsTable,
  JobTicketsTable,
  KarigarsTable,
  LocationsTable,
  LotsTable,
  MaterialTransactionsTable,
  MetalAccountsTable,
  MetalMovementsTable,
  MembershipRolesTable,
  ModerationReportsTable,
  ProductComplianceDataTable,
  PublicListingsTable,
  RateObservationsTable,
  RolePermissionsTable,
  NotificationsTable,
  OpsSnapshotsTable,
  PartyLedgerEntriesTable,
  PaymentsTable,
  PlansTable,
  PosTransactionsTable,
  PriceListsTable,
  PriceSnapshotsTable,
  PricingRulesTable,
  ProductionAuditEntriesTable,
  ProductionOrdersTable,
  ProductionCostSnapshotsTable,
  ProviderRecordsTable,
  PurchaseOrderReceiptsTable,
  PurchaseOrdersTable,
  QcRecordsTable,
  QuotationsTable,
  ReconciliationAdjustmentsTable,
  ReconciliationCountsTable,
  ReservationsTable,
  RepairOrdersTable,
  RfqsTable,
  RoutingsTable,
  RulebookVersionsTable,
  SalesOrdersTable,
  SalesReturnsTable,
  SalesShipmentsTable,
  SellerProfilesTable,
  SensitiveApprovalsTable,
  SettlementsTable,
  StockMovementsTable,
  StoredFilesTable,
  SubscriptionsTable,
  SupportTicketsTable,
  TradeReferencesTable,
  TenantRecordsTable,
  TradeTemplatesTable,
  TradesTable,
  WarehousesTable,
  WorkOrdersTable,
} from './tables/index.ts';

export * from './tables/index.ts';

/** وضعیت چرخه حیات کاربر. */
export type UserStatus = 'pending_verification' | 'active' | 'suspended' | 'deleted';

/** هدف صدور کد یک‌بارمصرف. */
export type OtpPurpose = 'login' | 'invite_accept' | 'phone_change';

/** نوع شخصیت حقوقی سازمان. */
export type OrganizationType = 'manufacturer' | 'wholesaler' | 'retailer' | 'keifi' | 'consumer' | 'platform';

/** وضعیت سازمان. */
export type OrganizationStatus = 'pending' | 'active' | 'suspended' | 'closed';

/** نقش کاربر در یک سازمان. */
export type MembershipRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'accountant'
  | 'warehouse'
  | 'viewer';

/** وضعیت عضویت کاربر در سازمان. */
export type MembershipStatus = 'invited' | 'active' | 'suspended' | 'removed';

/** وضعیت پردازش پیام outbox. */
export type OutboxStatus = 'pending' | 'processing' | 'processed' | 'failed';

export interface UsersTable {
  id: Generated<string>;
  /** شماره موبایل نرمال‌شده (E.164 بدون علامت +). */
  phone: string;
  phone_verified_at: Date | null;
  status: UserStatus;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface OtpChallengesTable {
  id: Generated<string>;
  phone: string;
  /** هش کد؛ کد خام هرگز ذخیره نمی‌شود. */
  code_hash: string;
  purpose: OtpPurpose;
  expires_at: Date;
  consumed_at: Date | null;
  attempts: number;
  created_at: Generated<Date>;
}

export interface SessionsTable {
  id: Generated<string>;
  user_id: string;
  /** هش refresh token؛ توکن خام ذخیره نمی‌شود. */
  refresh_token_hash: string;
  user_agent: string | null;
  ip: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Generated<Date>;
}

export interface CredentialsTable {
  id: Generated<string>;
  user_id: string;
  type: string;
  secret_hash: string;
  label: string | null;
  created_at: Generated<Date>;
  rotated_at: Date | null;
  revoked_at: Date | null;
  revoked_reason: string | null;
}

export interface OrganizationsTable {
  id: Generated<string>;
  name: string;
  /** شناسه یکتا برای URL و انتخاب سازمان در shell. */
  slug: string;
  type: OrganizationType;
  status: OrganizationStatus;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface OrganizationLocationsTable {
  id: Generated<string>;
  organization_id: string;
  name: string;
  address: string | null;
  city: string | null;
  province: string | null;
  is_primary: boolean;
  created_at: Generated<Date>;
}

export interface OrganizationCapabilitiesTable {
  id: Generated<string>;
  organization_id: string;
  /** شناسه قابلیت (مثلاً `manufacturing.custom_order`). */
  capability: string;
  granted_at: Generated<Date>;
}

export interface MembershipsTable {
  id: Generated<string>;
  organization_id: string;
  user_id: string;
  role: MembershipRole;
  status: MembershipStatus;
  invited_by: string | null;
  invited_at: Date | null;
  accepted_at: Date | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface InvitationsTable {
  id: Generated<string>;
  organization_id: string;
  phone: string;
  role: MembershipRole;
  /** هش توکن دعوت؛ توکن خام فقط در لینک دعوت می‌ماند. */
  token_hash: string;
  expires_at: Date;
  accepted_at: Date | null;
  revoked_at: Date | null;
  created_by: string | null;
  created_at: Generated<Date>;
}

export interface AuditEventsTable {
  id: Generated<string>;
  /** رویدادهای سطح پلتفرم می‌توانند بدون سازمان ثبت شوند. */
  organization_id: string | null;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  payload: unknown;
  created_at: Generated<Date>;
}

export interface OutboxMessagesTable {
  id: Generated<string>;
  organization_id: string | null;
  topic: string;
  event_type: string;
  schema_version: Generated<number>;
  payload: unknown;
  occurred_at: Date;
  actor_id: string | null;
  correlation_id: string | null;
  causation_id: string | null;
  aggregate_version: number | null;
  status: OutboxStatus;
  attempts: number;
  available_at: Date;
  processed_at: Date | null;
  created_at: Generated<Date>;
}

export interface InboxMessagesTable {
  id: Generated<string>;
  /** شناسه پیام یکتا برای پردازش idempotent. */
  message_id: string;
  topic: string;
  payload: unknown;
  processed_at: Date | null;
  created_at: Generated<Date>;
}

/** جدول خانواده‌های محصول کاتالوگ (tenant-scoped). */
export interface FamiliesTable {
  id: Generated<string>;
  organization_id: string;
  code: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: Generated<Date>;
}

/** جدول طرح‌های کاتالوگ (tenant-scoped). */
export interface DesignsTable {
  id: Generated<string>;
  organization_id: string;
  family_id: string;
  code: string;
  name: string;
  description: string;
  /** عیار پیش‌فرض بر مبنای 1000. */
  default_fineness: number;
  /** وزن پیش‌فرض NUMERIC(20,6) به‌صورت string (هرگز float). */
  default_weight_g: string;
  is_active: boolean;
  created_at: Generated<Date>;
}

/** جدول واحدهای فروش کاتالوگ (tenant-scoped). */
export interface SkusTable {
  id: Generated<string>;
  organization_id: string;
  design_id: string;
  /** دسته‌بندی محصول (nullable فقط برای رکوردهای قدیمی پیش از مهاجرت). */
  category_id: string | null;
  sku_code: string;
  barcode: string | null;
  description: string;
  is_active: boolean;
  created_at: Generated<Date>;
}

/** جدول واریانت‌های SKU (tenant-scoped). */
export interface VariantsTable {
  id: Generated<string>;
  sku_id: string;
  attribute_key: string;
  attribute_value: string;
  created_at: Generated<Date>;
}

/** نوع طرف حساب. */
export type PartyType = 'customer' | 'supplier' | 'karigar' | 'contractor' | 'other';

/** نوع مالک سند. */
export type DocumentOwnerType = 'party' | 'catalog' | 'order' | 'organization';

/** نوع MIME مجاز سند. */
export type DocumentMimeType = 'image/png' | 'image/jpeg' | 'application/pdf';

export interface PartiesTable {
  id: Generated<string>;
  organization_id: string;
  type: PartyType;
  name: string;
  phone: string | null;
  email: string | null;
  national_id: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ContactsTable {
  id: Generated<string>;
  party_id: string;
  label: string;
  phone: string | null;
  email: string | null;
  is_primary: boolean;
  created_at: Generated<Date>;
}

export interface DocumentsTable {
  id: Generated<string>;
  organization_id: string;
  owner_type: DocumentOwnerType;
  owner_id: string;
  file_name: string;
  mime_type: DocumentMimeType;
  size_bytes: bigint;
  storage_key: string;
  checksum: string;
  uploaded_by: string | null;
  uploaded_at: Generated<Date>;
  is_private: boolean;
}

/** جدول روابط تجاری میان دو سازمان. */
export interface BusinessRelationshipsTable {
  id: Generated<string>;
  from_organization_id: string;
  to_organization_id: string;
  type: string;
  status: string;
  requested_by: string | null;
  requested_at: Generated<Date>;
  responded_at: Date | null;
  revoked_at: Date | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** جدول موافقت‌های اشتراک داده. */
export interface DataShareConsentsTable {
  id: Generated<string>;
  relationship_id: string;
  owner_organization_id: string;
  consumer_organization_id: string;
  scope: string;
  granted_at: Generated<Date>;
  revoked_at: Date | null;
  expires_at: Date | null;
}

export interface SchemaMigrationsTable {
  name: string;
  executed_at: Generated<Date>;
}

/** تایپ ریشه پایگاه‌داده که به Kysely داده می‌شود. */
export interface Database {
  users: UsersTable;
  otp_challenges: OtpChallengesTable;
  sessions: SessionsTable;
  organizations: OrganizationsTable;
  organization_locations: OrganizationLocationsTable;
  organization_capabilities: OrganizationCapabilitiesTable;
  credentials: CredentialsTable;
  membership_roles: MembershipRolesTable;
  memberships: MembershipsTable;
  invitations: InvitationsTable;
  audit_events: AuditEventsTable;
  outbox_messages: OutboxMessagesTable;
  inbox_messages: InboxMessagesTable;
  brands: BrandsTable;
  categories: CategoriesTable;
  families: FamiliesTable;
  designs: DesignsTable;
  skus: SkusTable;
  variants: VariantsTable;
  parties: PartiesTable;
  contacts: ContactsTable;
  documents: DocumentsTable;
  business_relationships: BusinessRelationshipsTable;
  data_share_consents: DataShareConsentsTable;
  plans: PlansTable;
  subscriptions: SubscriptionsTable;
  invoices: InvoicesTable;
  payments: PaymentsTable;
  metal_accounts: MetalAccountsTable;
  metal_movements: MetalMovementsTable;
  warehouses: WarehousesTable;
  locations: LocationsTable;
  lots: LotsTable;
  reservations: ReservationsTable;
  stock_movements: StockMovementsTable;
  accounts: AccountsTable;
  atomic_postings: AtomicPostingsTable;
  settlements: SettlementsTable;
  consumer_orders: ConsumerOrdersTable;
  journal_entries: JournalEntriesTable;
  journal_lines: JournalLinesTable;
  party_ledger_entries: PartyLedgerEntriesTable;
  fa_receipts: FaReceiptsTable;
  fa_payments: FaPaymentsTable;
  fiscal_periods: FiscalPeriodsTable;
  reconciliation_counts: ReconciliationCountsTable;
  reconciliation_adjustments: ReconciliationAdjustmentsTable;
  journal_reviews: JournalReviewsTable;
  fa_audit_entries: FaAuditEntriesTable;
  production_orders: ProductionOrdersTable;
  production_cost_snapshots: ProductionCostSnapshotsTable;
  boms: BomsTable;
  routings: RoutingsTable;
  work_orders: WorkOrdersTable;
  job_tickets: JobTicketsTable;
  material_transactions: MaterialTransactionsTable;
  karigars: KarigarsTable;
  qc_records: QcRecordsTable;
  finished_goods_receipts: FinishedGoodsReceiptsTable;
  production_audit_entries: ProductionAuditEntriesTable;
  rfqs: RfqsTable;
  quotations: QuotationsTable;
  purchase_orders: PurchaseOrdersTable;
  purchase_order_receipts: PurchaseOrderReceiptsTable;
  change_requests: ChangeRequestsTable;
  sales_orders: SalesOrdersTable;
  sales_shipments: SalesShipmentsTable;
  sales_returns: SalesReturnsTable;
  price_lists: PriceListsTable;
  pricing_rules: PricingRulesTable;
  price_snapshots: PriceSnapshotsTable;
  trade_templates: TradeTemplatesTable;
  trades: TradesTable;
  deliveries: DeliveriesTable;
  pos_transactions: PosTransactionsTable;
  repair_orders: RepairOrdersTable;
  document_templates: DocumentTemplatesTable;
  document_template_versions: DocumentTemplateVersionsTable;
  stored_files: StoredFilesTable;
  export_jobs: ExportJobsTable;
  seller_profiles: SellerProfilesTable;
  inquiries: InquiriesTable;
  favorites: FavoritesTable;
  moderation_reports: ModerationReportsTable;
  product_compliance_data: ProductComplianceDataTable;
  public_listings: PublicListingsTable;
  rate_observations: RateObservationsTable;
  role_permissions: RolePermissionsTable;
  tenant_records: TenantRecordsTable;
  support_tickets: SupportTicketsTable;
  trade_references: TradeReferencesTable;
  provider_records: ProviderRecordsTable;
  admin_audit_entries: AdminAuditEntriesTable;
  sensitive_approvals: SensitiveApprovalsTable;
  import_batches: ImportBatchesTable;
  import_mappings: ImportMappingsTable;
  rulebook_versions: RulebookVersionsTable;
  compliance_invoices: ComplianceInvoicesTable;
  compliance_invoice_items: ComplianceInvoiceItemsTable;
  ops_snapshots: OpsSnapshotsTable;
  notifications: NotificationsTable;
  schema_migrations: SchemaMigrationsTable;
}

/** جداول tenant-scoped که RLS روی آن‌ها فعال می‌شود. */
export const TENANT_SCOPED_TABLES = [
  'organization_locations',
  'organization_capabilities',
  'membership_roles',
  'role_permissions',
  'memberships',
  'invitations',
  'audit_events',
  'outbox_messages',
  'brands',
  'categories',
  'families',
  'designs',
  'skus',
  'variants',
  'product_compliance_data',
  'public_listings',
  'parties',
  'contacts',
  'documents',
  'business_relationships',
  'data_share_consents',
  'subscriptions',
  'invoices',
  'payments',
  'metal_accounts',
  'metal_movements',
  'warehouses',
  'locations',
  'lots',
  'reservations',
  'stock_movements',
  'accounts',
  'journal_entries',
  'atomic_postings',
  'consumer_orders',
  'settlements',
  'journal_lines',
  'party_ledger_entries',
  'fa_receipts',
  'fa_payments',
  'fiscal_periods',
  'reconciliation_counts',
  'reconciliation_adjustments',
  'journal_reviews',
  'fa_audit_entries',
  'production_orders',
  'boms',
  'routings',
  'work_orders',
  'job_tickets',
  'material_transactions',
  'karigars',
  'qc_records',
  'finished_goods_receipts',
  'production_audit_entries',
  'rfqs',
  'quotations',
  'purchase_orders',
  'purchase_order_receipts',
  'change_requests',
  'sales_orders',
  'sales_shipments',
  'sales_returns',
  'price_lists',
  'pricing_rules',
  'price_snapshots',
  'rate_observations',
  'trade_templates',
  'trades',
  'deliveries',
  'pos_transactions',
  'repair_orders',
  'document_templates',
  'document_template_versions',
  'stored_files',
  'export_jobs',
  'seller_profiles',
  'tenant_records',
  'support_tickets',
  'trade_references',
  'sensitive_approvals',
  'import_batches',
  'import_mappings',
  'rulebook_versions',
  'compliance_invoices',
  'compliance_invoice_items',
  'ops_snapshots',
  'notifications',
] as const;

export type TenantScopedTable = (typeof TENANT_SCOPED_TABLES)[number];
