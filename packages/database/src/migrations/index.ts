/**
 * @jip/database — فهرست مرتب migrationها.
 *
 * هر migration جدید باید با شماره یکتا و به ترتیب صعودی به این آرایه اضافه شود.
 * runner فقط migrationهای اجرانشده را اجرا می‌کند، بنابراین ترتیب این آرایه
 * باید ترتیب واقعی تحول اسکیما باشد.
 *
 * ترتیب اجرا:
 * - 001 هویت/سازمان/زیرساخت (با RLS شش جدول tenant-scoped خودش).
 * - 003/004/005 دامنه‌هایuers party/catalog/network (هر کدام RLS داخلی خودشان).
 * - 006 اصلاح RLS جدول‌های فرزند contacts/variants.
 * - 007 تا 023 جدول‌های per-context هر فاز + RLS (org مستقیم یا فرزند).
 */

import type { Migration } from './runner.ts';
import { migration as initial } from './001_initial.ts';
import { migration as parties } from './003_parties.ts';
import { migration as catalog } from './004_catalog.ts';
import { migration as network } from './005_network.ts';
import { migration as fixChildRls } from './006_fix_child_rls.ts';
import { migration as billing } from './007_billing.ts';
import { migration as goldLedger } from './008_gold_ledger.ts';
import { migration as inventory } from './009_inventory.ts';
import { migration as financialAccounting } from './010_financial_accounting.ts';
import { migration as production } from './011_production.ts';
import { migration as procurement } from './012_procurement.ts';
import { migration as sales } from './013_sales.ts';
import { migration as pricing } from './014_pricing.ts';
import { migration as keifi } from './015_keifi.ts';
import { migration as documents } from './016_documents.ts';
import { migration as reporting } from './017_reporting.ts';
import { migration as discovery } from './018_discovery.ts';
import { migration as platformAdmin } from './019_platform_admin.ts';
import { migration as authorization } from './020_authorization.ts';
import { migration as importCtx } from './021_import.ts';
import { migration as compliance } from './022_compliance.ts';
import { migration as opsNotifications } from './023_ops_notifications.ts';
import { migration as outboxEnvelope } from './024_outbox_envelope.ts';
import { migration as identityCredentials } from './025_identity_credentials.ts';
import { migration as membershipRoles } from './026_membership_roles.ts';
import { migration as rolePermissions } from './027_role_permissions.ts';
import { migration as catalogComplianceListings } from './028_catalog_compliance_listings.ts';
import { migration as pricingObservations } from './029_pricing_observations.ts';
import { migration as networkTradeRefs } from './030_network_trade_refs.ts';
import { migration as catalogBrandsCategories } from './031_catalog_brands_categories.ts';
import { migration as invoiceNumberSequence } from './032_invoice_number_sequence.ts';
import { migration as publicReadPolicies } from './033_public_read_policies.ts';
import { migration as subscriptionRenewals } from './034_subscription_renewals.ts';
import { migration as textRefsInventoryGold } from './035_text_refs_inventory_gold.ts';
import { migration as financialAlignment } from './036_financial_alignment.ts';
import { migration as financialPartyText } from './037_financial_party_text.ts';
import { migration as procurementAlignment } from './038_procurement_alignment.ts';
import { migration as productionActorText } from './039_production_actor_text.ts';
import { migration as keifiAuthActorText } from './040_keifi_auth_actor_text.ts';
import { migration as notificationsUserText } from './041_notifications_user_text.ts';
import { migration as complianceActorText } from './042_compliance_actor_text.ts';
import { migration as membershipSelfRead } from './043_membership_self_read.ts';
import { migration as platformScope } from './044_platform_scope.ts';
import { migration as planPriceSchedule } from './045_plan_price_schedule.ts';
import { migration as atomicSettlement } from './046_atomic_settlement.ts';
import { migration as consumerOrders } from './047_consumer_orders.ts';
import { migration as productionCosting } from './048_production_costing.ts';
import { migration as goldLedgerSafety } from './049_gold_ledger_safety.ts';
import { migration as reconciliationSingleAdjustment } from './050_reconciliation_single_adjustment.ts';

export const migrations: readonly Migration[] = [
  initial,
  parties,
  catalog,
  network,
  fixChildRls,
  billing,
  goldLedger,
  inventory,
  financialAccounting,
  production,
  procurement,
  sales,
  pricing,
  keifi,
  documents,
  reporting,
  discovery,
  platformAdmin,
  authorization,
  importCtx,
  compliance,
  opsNotifications,
  outboxEnvelope,
  identityCredentials,
  membershipRoles,
  rolePermissions,
  catalogComplianceListings,
  pricingObservations,
  networkTradeRefs,
  catalogBrandsCategories,
  invoiceNumberSequence,
  publicReadPolicies,
  subscriptionRenewals,
  textRefsInventoryGold,
  financialAlignment,
  financialPartyText,
  procurementAlignment,
  productionActorText,
  keifiAuthActorText,
  notificationsUserText,
  complianceActorText,
  membershipSelfRead,
  platformScope,
  planPriceSchedule,
  atomicSettlement,
  consumerOrders,
  productionCosting,
  goldLedgerSafety,
  reconciliationSingleAdjustment,
];

export { runMigrations } from './runner.ts';
export type { Migration, MigrationResult } from './runner.ts';
