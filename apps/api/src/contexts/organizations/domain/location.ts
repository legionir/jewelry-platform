/**
 * Organizations context — entity شعبه (location).
 *
 * هر سازمان می‌تواند چند شعبه داشته باشد اما فقط یکی از آن‌ها «شعبه اصلی»
 * (is_primary) است. این قید در دامنه با `withSinglePrimary` مدل شده تا لایه
 * application بتواند هنگام تغییر شعبه اصلی، بقیه را غیراصلی کند.
 */

import { InvalidLocationNameError } from './errors.js';

/** entity شعبه سازمان. */
export interface OrganizationLocation {
  readonly id: string;
  readonly organizationId: string;
  readonly name: string;
  readonly address: string | null;
  readonly city: string | null;
  readonly province: string | null;
  readonly isPrimary: boolean;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت شعبه جدید. */
export interface CreateLocationInput {
  id: string;
  organizationId: string;
  name: string;
  address?: string | null;
  city?: string | null;
  province?: string | null;
  /** آیا این شعبه اصلی است؟ پیش‌فرض false. */
  isPrimary?: boolean;
  createdAt?: Date;
}

export const LOCATION_NAME_MAX_LENGTH = 200;

/** ساخت شعبه با اعتبارسنجی نام. */
export function createLocation(input: CreateLocationInput): OrganizationLocation {
  const name = input.name.trim();
  if (name.length === 0 || name.length > LOCATION_NAME_MAX_LENGTH) {
    throw new InvalidLocationNameError();
  }

  return {
    id: input.id,
    organizationId: input.organizationId,
    name,
    address: input.address?.trim() || null,
    city: input.city?.trim() || null,
    province: input.province?.trim() || null,
    isPrimary: input.isPrimary ?? false,
    createdAt: input.createdAt ?? new Date(),
  };
}

/** نتیجه اعمال قید «فقط یک شعبه اصلی» روی یک فهرست شعبه. */
export interface PrimaryFlag {
  readonly id: string;
  readonly isPrimary: boolean;
}

/**
 * با توجه به فهرست شعبه‌های یک سازمان، پرچم isPrimary هر یک را طوری برمی‌گرداند
 * که فقط شعبه `primaryId` اصلی بماند. خروجی برای به‌روزرسانی repository استفاده
 * می‌شود (شعبه‌های دیگر باید false شوند).
 */
export function withSinglePrimary(
  locations: readonly OrganizationLocation[],
  primaryId: string,
): PrimaryFlag[] {
  return locations.map((location) => ({
    id: location.id,
    isPrimary: location.id === primaryId,
  }));
}
