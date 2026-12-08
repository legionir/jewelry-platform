/**
 * Compliance context — entity «rulebook نسخه‌دار».
 *
 * هر نسخه از rulebook پس از ایجاد immutable است؛ فعال‌سازی با تاریخ اثر
 * (effectiveFrom) انجام می‌شود و «نسخه فعال در لحظهٔ مشخص» با جست‌وجوی
 * جدیدترین نسخه‌ای که effectiveFrom آن <= لحظهٔ داده‌شده است تعیین می‌گردد.
 */

/** وضعیت نسخه rulebook. */
export const RulebookVersionStatus = {
  Draft: 'draft',
  Active: 'active',
  Superseded: 'superseded',
} as const;

export type RulebookVersionStatus =
  (typeof RulebookVersionStatus)[keyof typeof RulebookVersionStatus];

/** entity نسخه rulebook. */
export interface RulebookVersion {
  readonly id: string;
  readonly organizationId: string;
  /** کلید rulebook (مثلاً VAT یا VAT_RETURN). */
  readonly code: string;
  /** شماره نسخه (۱-بنیاد، per organization+code). */
  readonly version: number;
  /** محتوای نسخه (JSON-serializable). */
  readonly content: string;
  readonly status: RulebookVersionStatus;
  /** تاریخ اثر فعال‌سازی (null = هنوز فعال نشده). */
  readonly effectiveFrom: Date | null;
  readonly createdByUserId: string;
  readonly createdAt: Date;
}

/** داده ساخت نسخه جدید. */
export interface CreateRulebookVersionInput {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly version: number;
  readonly content: string;
  readonly createdByUserId: string;
  readonly createdAt?: Date;
}

/** ساخت نسخه جدید (بدون side-effect، همیشه draft). */
export function createRulebookVersion(input: CreateRulebookVersionInput): RulebookVersion {
  return {
    id: input.id,
    organizationId: input.organizationId,
    code: input.code,
    version: input.version,
    content: input.content,
    status: RulebookVersionStatus.Draft,
    effectiveFrom: null,
    createdByUserId: input.createdByUserId,
    createdAt: input.createdAt ?? new Date(),
  };
}

/** فعال‌سازی نسخه با تاریخ اثر (نسخه را کپی immutable می‌کند). */
export function activateRulebookVersion(
  version: RulebookVersion,
  effectiveFrom: Date,
): RulebookVersion {
  return {
    ...version,
    status: RulebookVersionStatus.Active,
    effectiveFrom,
  };
}

/** بازنشستن نسخه فعال‌شده به superseded (وقتی نسخه جدیدتری فعال می‌شود). */
export function supersedeRulebookVersion(version: RulebookVersion): RulebookVersion {
  return { ...version, status: RulebookVersionStatus.Superseded };
}

/**
 * نسخه فعال در لحظهٔ مشخص: جدیدترین نسخه Active که effectiveFrom آن <= at است.
 */
export function resolveActiveVersionAt(
  versions: readonly RulebookVersion[],
  at: Date,
): RulebookVersion | null {
  let best: RulebookVersion | null = null;
  for (const version of versions) {
    if (version.status !== RulebookVersionStatus.Active) continue;
    if (!version.effectiveFrom) continue;
    if (version.effectiveFrom.getTime() > at.getTime()) continue;
    if (!best || version.version > best.version) {
      best = version;
    }
  }
  return best;
}
