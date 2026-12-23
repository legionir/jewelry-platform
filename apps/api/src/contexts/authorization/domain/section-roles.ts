/**
 * Authorization context — ماتریس «بخش × نقش × قابلیت پلن» (BIZ-10).
 *
 * این ماژول مرجع واحدِ کد برای هفت بخش سیستم است: هر بخش کدام نقش‌های عضویت
 * (از ماتریس RBAC) را می‌بیند، برای خواندن/نوشتن چه مجوزی لازم است و کدام
 * قابلیت‌های پلن (billing: features) را مصرف می‌کند. مستند انسانی آن در
 * `docs/security/auth-rbac.md` §۶ است و تست `section-roles.test.ts` از
 * هم‌خوانی این دو با `PERMISSIONS_MATRIX` و ویژگی‌های seed پلن‌ها محافظت می‌کند.
 */

import { ALL_PERMISSIONS, type AuthorizationPermission } from './permissions.js';

/** شناسه هفت بخش محصول. */
export const GUILD_SECTION_IDS = [
  'api',
  'manufacturer',
  'retailer',
  'wholesaler',
  'keifi',
  'consumer',
  'platform-admin',
] as const;

export type GuildSectionId = (typeof GUILD_SECTION_IDS)[number];

/** کلیدهای قابلیت پلن که در seed پلن‌ها (billing) استفاده می‌شوند. */
export const PLAN_FEATURE_KEYS = [
  'core',
  'inventory',
  'pos',
  'accounting',
  'network',
  'reports',
  'api',
] as const;

export type PlanFeatureKey = (typeof PLAN_FEATURE_KEYS)[number];

/** نوع دسترسی‌سنجی هر بخش. */
export type SectionAuthModel = 'jwt-membership' | 'platform-key' | 'public';

export interface GuildSectionAccess {
  readonly id: GuildSectionId;
  readonly title: string;
  /** اپ فرانت‌اند یا null برای API خالص. */
  readonly app: string | null;
  readonly authModel: SectionAuthModel;
  /** مجوزهای عضویت لازم برای خواندن (GET/HEAD). */
  readonly readPermissions: readonly AuthorizationPermission[];
  /** مجوزهای عضویت لازم برای نوشتن. */
  readonly writePermissions: readonly AuthorizationPermission[];
  /** قابلیت‌های پلن که این بخش را فعال می‌کنند (خالی = بدون محدودیت پلن). */
  readonly planFeatures: readonly PlanFeatureKey[];
}

const P = {
  orgRead: 'org:read',
  orgUpdate: 'org:update',
  memberRead: 'member:read',
  catalogRead: 'catalog:read',
  catalogWrite: 'catalog:write',
  orderRead: 'order:read',
  orderWrite: 'order:write',
  ledgerRead: 'ledger:read',
  ledgerWrite: 'ledger:write',
  warehouseRead: 'warehouse:read',
  warehouseWrite: 'warehouse:write',
  reportRead: 'report:read',
  reportWrite: 'report:write',
  documentRead: 'document:read',
  documentWrite: 'document:write',
  discoveryRead: 'discovery:read',
  discoveryWrite: 'discovery:write',
  discoveryModerate: 'discovery:moderate',
  tenantRead: 'platform:tenant_read',
  tenantWrite: 'platform:tenant_write',
  supportRead: 'platform:support_read',
  supportWrite: 'platform:support_write',
  providerRead: 'platform:provider_read',
  providerWrite: 'platform:provider_write',
  auditRead: 'platform:audit_read',
  outboxReplay: 'platform:outbox_replay',
} as const satisfies Record<string, AuthorizationPermission>;

/** ماتریس کامل بخش‌ها. */
export const GUILD_SECTIONS: readonly GuildSectionAccess[] = [
  {
    id: 'api',
    title: 'API (برای مشتریان سازمانی)',
    app: null,
    authModel: 'jwt-membership',
    readPermissions: [P.orgRead, P.catalogRead, P.orderRead, P.reportRead],
    writePermissions: [P.orderWrite, P.catalogWrite, P.reportWrite],
    planFeatures: ['api'],
  },
  {
    id: 'manufacturer',
    title: 'تولیدکننده',
    app: 'manufacturer-web',
    authModel: 'jwt-membership',
    readPermissions: [P.orderRead, P.catalogRead, P.warehouseRead, P.reportRead],
    writePermissions: [P.orderWrite, P.catalogWrite, P.warehouseWrite],
    planFeatures: ['core', 'inventory', 'reports'],
  },
  {
    id: 'retailer',
    title: 'طلافروش',
    app: 'retailer-web',
    authModel: 'jwt-membership',
    readPermissions: [P.catalogRead, P.orderRead, P.warehouseRead, P.ledgerRead],
    writePermissions: [P.orderWrite, P.catalogWrite, P.warehouseWrite],
    planFeatures: ['core', 'inventory', 'pos'],
  },
  {
    id: 'wholesaler',
    title: 'عمده‌فروش',
    app: 'wholesaler-web',
    authModel: 'jwt-membership',
    readPermissions: [P.catalogRead, P.orderRead, P.warehouseRead, P.reportRead],
    writePermissions: [P.orderWrite, P.catalogWrite, P.warehouseWrite],
    planFeatures: ['core', 'inventory', 'network'],
  },
  {
    id: 'keifi',
    title: 'کیفی (کیف و تعمیرگاه)',
    app: 'keifi-web',
    authModel: 'jwt-membership',
    readPermissions: [P.orderRead, P.catalogRead, P.warehouseRead],
    writePermissions: [P.orderWrite, P.warehouseWrite],
    planFeatures: ['core', 'pos'],
  },
  {
    id: 'consumer',
    title: 'مصرف‌کننده',
    app: 'consumer-web',
    authModel: 'public',
    readPermissions: [P.discoveryRead],
    writePermissions: [],
    planFeatures: ['network'],
  },
  {
    id: 'platform-admin',
    title: 'ادمین پلتفرم',
    app: 'platform-admin-web',
    authModel: 'platform-key',
    readPermissions: [P.tenantRead, P.supportRead, P.providerRead, P.auditRead],
    writePermissions: [P.tenantWrite, P.supportWrite, P.providerWrite, P.outboxReplay],
    planFeatures: [],
  },
];

/** یافتن بخش با شناسه. */
export function sectionById(id: GuildSectionId): GuildSectionAccess {
  const found = GUILD_SECTIONS.find((s) => s.id === id);
  if (found === undefined) {
    throw new Error('بخش ناشناخته: ' + id);
  }
  return found;
}

/** آیا این مجوز در فهرست مجوزهای شناخته‌شده API هست؟ */
export function isKnownPermission(permission: string): boolean {
  return (ALL_PERMISSIONS as readonly string[]).indexOf(permission) >= 0;
}

/** آیا این کلید در فهرست قابلیت‌های پلن هست؟ */
export function isKnownPlanFeature(feature: string): boolean {
  return (PLAN_FEATURE_KEYS as readonly string[]).indexOf(feature) >= 0;
}
