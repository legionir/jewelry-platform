/**
 * Network context — entity «رابطه تجاری» (BusinessRelationship).
 *
 * رابطه بین دو سازمان، دوطرفه است (هر دو طرف آن را می‌بینند) اما هر سازمان
 * فقط رکورد خودش را می‌بیند (tenant isolation): یعنی فهرست‌گیری همیشه با
 * شناسه سازمان جاری فیلتر می‌شود و سازمان ثالث هرگز رکورد را نمی‌بیند.
 */

import {
  AlreadyRelatedError,
  InvalidRelationshipError,
  SelfRelationshipError,
} from './errors.js';

/** نوع رابطه تجاری. */
export const RELATIONSHIP_TYPES = ['supplier', 'customer', 'partner'] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

/** وضعیت چرخه حیات رابطه. */
export const RELATIONSHIP_STATUSES = [
  'pending',
  'active',
  'revoked',
  'rejected',
] as const;
export type RelationshipStatus = (typeof RELATIONSHIP_STATUSES)[number];

/** entity رابطه تجاری. */
export interface BusinessRelationship {
  readonly id: string;
  readonly fromOrganizationId: string;
  readonly toOrganizationId: string;
  readonly type: RelationshipType;
  readonly status: RelationshipStatus;
  /** شناسه کاربر درخواست‌کننده (برای حسابرسی). */
  readonly requestedBy: string | null;
  readonly requestedAt: Date;
  readonly respondedAt: Date | null;
  readonly revokedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** داده لازم برای ساخت رابطه جدید. */
export interface CreateRelationshipInput {
  id: string;
  fromOrganizationId: string;
  toOrganizationId: string;
  type: RelationshipType;
  requestedBy?: string | null;
  requestedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

/** آیا مقدار، نوع رابطه معتبر است؟ */
export function isValidRelationshipType(value: unknown): value is RelationshipType {
  return typeof value === 'string' && (RELATIONSHIP_TYPES as readonly string[]).includes(value);
}

/** آیا رابطه در وضعیت داده‌شده است؟ */
export function isRelationshipInStatus(
  relationship: BusinessRelationship,
  status: RelationshipStatus,
): boolean {
  return relationship.status === status;
}

/** آیا سازمان جاری یکی از دو طرف رابطه است؟ (tenant isolation) */
export function isRelationshipVisibleTo(
  relationship: BusinessRelationship,
  organizationId: string,
): boolean {
  return (
    relationship.fromOrganizationId === organizationId ||
    relationship.toOrganizationId === organizationId
  );
}

/** سازمان مقابل را از دید سازمان جاری برمی‌گرداند. */
export function counterpartOrganizationId(
  relationship: BusinessRelationship,
  organizationId: string,
): string {
  if (relationship.fromOrganizationId === organizationId) {
    return relationship.toOrganizationId;
  }
  if (relationship.toOrganizationId === organizationId) {
    return relationship.fromOrganizationId;
  }
  throw new InvalidRelationshipError(
    `سازمان ${organizationId} در رابطه ${relationship.id} شرکت ندارد.`,
  );
}

/**
 * ساخت رابطه تجاری با اعتبارسنجی نوع و قاعده from ≠ to.
 *
 * یکتایی رابطه (AlreadyRelatedError) در لایه repository/use case اعمال می‌شود
 * چون repository تنها جایی است که وضعیت موجود را می‌بیند.
 */
export function createRelationship(input: CreateRelationshipInput): BusinessRelationship {
  if (!isValidRelationshipType(input.type)) {
    throw new InvalidRelationshipError(`نوع رابطه نامعتبر است: ${String(input.type)}`);
  }
  const fromOrganizationId = input.fromOrganizationId.trim();
  const toOrganizationId = input.toOrganizationId.trim();
  if (fromOrganizationId.length === 0 || toOrganizationId.length === 0) {
    throw new InvalidRelationshipError('شناسه سازمان مبدأ و مقصد الزامی است.');
  }
  if (fromOrganizationId === toOrganizationId) {
    throw new SelfRelationshipError(fromOrganizationId);
  }

  const requestedAt = input.requestedAt ?? new Date();
  const createdAt = input.createdAt ?? requestedAt;
  return {
    id: input.id,
    fromOrganizationId,
    toOrganizationId,
    type: input.type,
    status: 'pending',
    requestedBy: input.requestedBy ?? null,
    requestedAt,
    respondedAt: null,
    revokedAt: null,
    createdAt,
    updatedAt: input.updatedAt ?? createdAt,
  };
}

/** پذیرش رابطه: فقط pending → active. */
export function acceptRelationship(
  relationship: BusinessRelationship,
  respondedAt: Date = new Date(),
): BusinessRelationship {
  if (relationship.status !== 'pending') {
    throw new InvalidRelationshipError(
      `فقط رابطه در وضعیت pending قابل پذیرش است (وضعیت فعلی: ${relationship.status}).`,
    );
  }
  return {
    ...relationship,
    status: 'active',
    respondedAt,
    updatedAt: respondedAt,
  };
}

/** رد رابطه: فقط pending → rejected. */
export function rejectRelationship(
  relationship: BusinessRelationship,
  respondedAt: Date = new Date(),
): BusinessRelationship {
  if (relationship.status !== 'pending') {
    throw new InvalidRelationshipError(
      `فقط رابطه در وضعیت pending قابل رد است (وضعیت فعلی: ${relationship.status}).`,
    );
  }
  return {
    ...relationship,
    status: 'rejected',
    respondedAt,
    updatedAt: respondedAt,
  };
}

/** لغو رابطه: فقط active → revoked. */
export function revokeRelationship(
  relationship: BusinessRelationship,
  revokedAt: Date = new Date(),
): BusinessRelationship {
  if (relationship.status !== 'active') {
    throw new InvalidRelationshipError(
      `فقط رابطه فعال قابل لغو است (وضعیت فعلی: ${relationship.status}).`,
    );
  }
  return {
    ...relationship,
    status: 'revoked',
    revokedAt,
    updatedAt: revokedAt,
  };
}

/** رابطه در وضعیت فعال است؟ */
export function isRelationshipActive(relationship: BusinessRelationship): boolean {
  return relationship.status === 'active';
}

/**
 * آیا رابطه‌ای بین دو سازمان وجود دارد؟
 * رابطه دوطرفه است، پس جهت (from/to) در این بررسی مهم نیست.
 */
export function relatesOrganizations(
  relationships: readonly BusinessRelationship[],
  fromOrganizationId: string,
  toOrganizationId: string,
): boolean {
  return relationships.some(
    (relationship) =>
      (relationship.fromOrganizationId === fromOrganizationId &&
        relationship.toOrganizationId === toOrganizationId) ||
      (relationship.fromOrganizationId === toOrganizationId &&
        relationship.toOrganizationId === fromOrganizationId),
  );
}

/** پرتاب AlreadyRelatedError اگر رابطه‌ای بین دو سازمان موجود باشد. */
export function assertNotAlreadyRelated(
  relationships: readonly BusinessRelationship[],
  fromOrganizationId: string,
  toOrganizationId: string,
): void {
  if (relatesOrganizations(relationships, fromOrganizationId, toOrganizationId)) {
    throw new AlreadyRelatedError(fromOrganizationId, toOrganizationId);
  }
}