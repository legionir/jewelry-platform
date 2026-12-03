/**
 * Organizations context — entity سازمان.
 *
 * سازمان ریشه tenant است؛ همه جداول tenant-scoped با organization_id به آن
 * وصل می‌شوند. slug شناسه عمومی و یکتای سازمان برای URL و انتخاب سازمان در
 * shell است.
 */

import { InvalidOrganizationNameError, InvalidSlugError } from './errors.js';

/** نوع شخصیت/نقش سازمان در پلتفرم. */
export const OrganizationType = {
  Manufacturer: 'manufacturer',
  Wholesaler: 'wholesaler',
  Keifi: 'keifi',
  Retailer: 'retailer',
  Consumer: 'consumer',
  Platform: 'platform',
} as const;

export type OrganizationType = (typeof OrganizationType)[keyof typeof OrganizationType];

/** وضعیت چرخه حیات سازمان. */
export const OrganizationStatus = {
  Pending: 'pending',
  Active: 'active',
  Suspended: 'suspended',
  Closed: 'closed',
} as const;

export type OrganizationStatus = (typeof OrganizationStatus)[keyof typeof OrganizationStatus];

/** فهرست مقادیر مجاز (برای اعتبارسنجی ورودی در لایه presentation). */
export const ORGANIZATION_TYPES = Object.values(OrganizationType) as readonly OrganizationType[];
export const ORGANIZATION_STATUSES =
  Object.values(OrganizationStatus) as readonly OrganizationStatus[];

/** entity سازمان. */
export interface Organization {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly type: OrganizationType;
  readonly status: OrganizationStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** داده لازم برای ساخت سازمان جدید. */
export interface CreateOrganizationInput {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  /** وضعیت اولیه؛ پیش‌فرض pending (تا تکمیل احراز و تأیید). */
  status?: OrganizationStatus;
  createdAt?: Date;
}

/** قواعد اعتبارسنجی نام و slug. */
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 200;
export const SLUG_MAX_LENGTH = 64;
/** فقط حروف کوچک لاتین، اعداد و خط تیره؛ شروع و پایان با حرف/عدد. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** آیا slug از نظر قالب معتبر است؟ (یکتایی در repository بررسی می‌شود) */
export function isValidSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(slug);
}

/** نرمال‌سازی نام: حذف فاصله‌های اضافی ابتدا/انتها و تکراری. */
export function normalizeOrganizationName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/**
 * تولید slug پایه از نام سازمان.
 * فقط حروف لاتین و اعداد نگه داشته می‌شود؛ بقیه به خط تیره تبدیل و لبه‌ها تمیز
 * می‌شوند. برای نام‌های غیرلاتین خروجی «org» است و use case پسوند یکتا می‌افزاید.
 */
export function slugify(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.length > 0 ? base.slice(0, SLUG_MAX_LENGTH) : 'org';
}

/**
 * ساخت نمونه سازمان با اعتبارسنجی نام و slug.
 * یکتایی slug مسئولیت لایه application است (بررسی repository).
 */
export function createOrganization(input: CreateOrganizationInput): Organization {
  const name = normalizeOrganizationName(input.name);
  if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) {
    throw new InvalidOrganizationNameError();
  }
  if (!isValidSlug(input.slug)) {
    throw new InvalidSlugError(input.slug);
  }

  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    name,
    slug: input.slug,
    type: input.type,
    status: input.status ?? OrganizationStatus.Pending,
    createdAt: now,
    updatedAt: now,
  };
}
