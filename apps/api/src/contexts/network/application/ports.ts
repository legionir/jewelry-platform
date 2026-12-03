/**
 * Network context — پورت‌های repository و سرویس‌های پایه.
 *
 * لایه application فقط به این interfaceها وابسته است؛ پیاده‌سازی واقعی
 * (in-memory برای تست، Kysely برای production) در infrastructure قرار دارد.
 */

import type { BusinessRelationship } from '../domain/relationship.js';
import type { DataShareConsent } from '../domain/consent.js';

/**
 * repository روابط تجاری.
 *
 * قرارداد tenant isolation: هر متد که «برای سازمان» است، orgId را می‌گیرد و
 * پیاده‌سازی باید نتایج را به سازمان جاری محدود کند.
 */
export interface RelationshipRepository {
  findById(id: string): Promise<BusinessRelationship | null>;
  /** رکورد فقط اگر سازمان جاری یکی از دو طرف رابطه باشد. */
  findVisibleById(id: string, organizationId: string): Promise<BusinessRelationship | null>;
  /** فهرست روابطی که سازمان جاری در آن شرکت دارد. */
  listForOrganization(organizationId: string): Promise<BusinessRelationship[]>;
  /** آیا رابطه‌ای بین دو سازمان وجود دارد؟ (دوطرفه) */
  existsBetween(fromOrganizationId: string, toOrganizationId: string): Promise<boolean>;
  create(relationship: BusinessRelationship): Promise<BusinessRelationship>;
  update(relationship: BusinessRelationship): Promise<BusinessRelationship>;
}

/** repository موافقت‌های اشتراک داده. */
export interface ConsentRepository {
  findById(id: string): Promise<DataShareConsent | null>;
  listByRelationship(relationshipId: string): Promise<DataShareConsent[]>;
  listForOwner(ownerOrganizationId: string): Promise<DataShareConsent[]>;
  create(consent: DataShareConsent): Promise<DataShareConsent>;
  update(consent: DataShareConsent): Promise<DataShareConsent>;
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