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
  payload: unknown;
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

/** جدول داخلی runner برای پیگیری migrationهای اجراشده. */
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
  memberships: MembershipsTable;
  invitations: InvitationsTable;
  audit_events: AuditEventsTable;
  outbox_messages: OutboxMessagesTable;
  inbox_messages: InboxMessagesTable;
  families: FamiliesTable;
  designs: DesignsTable;
  skus: SkusTable;
  variants: VariantsTable;
  parties: PartiesTable;
  contacts: ContactsTable;
  documents: DocumentsTable;
  business_relationships: BusinessRelationshipsTable;
  data_share_consents: DataShareConsentsTable;
  schema_migrations: SchemaMigrationsTable;
}

/** جداول tenant-scoped که RLS روی آن‌ها فعال می‌شود. */
export const TENANT_SCOPED_TABLES = [
  'organization_locations',
  'organization_capabilities',
  'memberships',
  'invitations',
  'audit_events',
  'outbox_messages',
  'families',
  'designs',
  'skus',
  'variants',
  'parties',
  'documents',
  'business_relationships',
  'data_share_consents',
] as const;

export type TenantScopedTable = (typeof TENANT_SCOPED_TABLES)[number];
