/**
 * Ops context — entity «snapshot پشتیبان».
 *
 * snapshot یک نگاشت از نام منبع داده به آرایه‌ای از entityها است؛ restore
 * همه‌یا-هیچ است و هرگز جزئی اجرا نمی‌شود.
 */

/** snapshot پشتیبان از داده‌های حافظه. */
export interface Snapshot {
  readonly id: string;
  readonly organizationId: string | null;
  readonly description: string;
  readonly createdAt: Date;
  /** نگاشت نام منبع → داده سریال‌شده. */
  readonly data: Readonly<Record<string, unknown>>;
}

/** ورودی ساخت snapshot. */
export interface CreateSnapshotInput {
  readonly id: string;
  readonly organizationId: string | null;
  readonly description: string;
  readonly data: Record<string, unknown>;
  readonly now: Date;
}

/** ساخت entity snapshot (نرمال‌سازی توضیح و اعتبارسنجی داده). */
export function createSnapshot(input: CreateSnapshotInput): Snapshot {
  const description = input.description.trim();
  if (description.length === 0) {
    throw new Error('توضیح snapshot نمی‌تواند خالی باشد.');
  }
  if (input.data === null || typeof input.data !== 'object') {
    throw new Error('داده snapshot باید یک شیء باشد.');
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    description,
    createdAt: input.now,
    data: { ...input.data },
  };
}
