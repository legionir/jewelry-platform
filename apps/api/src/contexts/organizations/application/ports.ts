/**
 * Organizations context — پورت‌های repository و سرویس‌های پایه.
 *
 * لایه application فقط به این interfaceها وابسته است؛ پیاده‌سازی واقعی
 * (in-memory برای تست، Kysely برای production) در infrastructure قرار دارد.
 */

import type { Organization, OrganizationStatus, OrganizationType } from '../domain/organization.js';
import type { OrganizationLocation } from '../domain/location.js';
import type { Capability, OrganizationCapability } from '../domain/capability.js';

/** فیلدهای قابل به‌روزرسانی پروفایل سازمان. */
export interface OrganizationProfilePatch {
  name?: string;
  type?: OrganizationType;
  status?: OrganizationStatus;
}

/** repository سازمان‌ها (جدول organizations — سطح پلتفرم، نه tenant-scoped). */
export interface OrganizationRepository {
  findById(id: string): Promise<Organization | null>;
  findBySlug(slug: string): Promise<Organization | null>;
  create(organization: Organization): Promise<Organization>;
  updateProfile(id: string, patch: OrganizationProfilePatch): Promise<Organization | null>;
}

/** repository شعبه‌ها (جدول tenant-scoped organization_locations). */
export interface LocationRepository {
  listByOrganization(organizationId: string): Promise<OrganizationLocation[]>;
  findById(organizationId: string, locationId: string): Promise<OrganizationLocation | null>;
  create(location: OrganizationLocation): Promise<OrganizationLocation>;
  /** تنظیم پرچم isPrimary؛ بقیه شعبه‌های همان سازمان باید false شوند. */
  setPrimary(organizationId: string, locationId: string): Promise<OrganizationLocation | null>;
}

/** repository قابلیت‌ها (جدول tenant-scoped organization_capabilities). */
export interface CapabilityRepository {
  listByOrganization(organizationId: string): Promise<OrganizationCapability[]>;
  /** اعطای قابلیت؛ اگر از قبل موجود باشد همان رکورد برگردانده می‌شود (idempotent). */
  grant(capability: OrganizationCapability): Promise<OrganizationCapability>;
  /** سلب قابلیت؛ true اگر رکوردی حذف شد. */
  revoke(organizationId: string, capability: Capability): Promise<boolean>;
}

/** تولید شناسه یکتا (تزریق‌شده تا تست‌ها قابل پیش‌بینی باشند). */
export interface IdGenerator {
  generate(): string;
}

/** ساعت سیستم (تزریق‌شده تا تست‌ها زمان‌محور باشند). */
export interface Clock {
  now(): Date;
}

/** پیاده‌سازی پیش‌فرض ساعت و شناسه برای production. */
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };
