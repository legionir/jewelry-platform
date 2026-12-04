/**
 * Inventory context — موقعیت (Location) داخل انبار.
 *
 * هر موقعیت متعلق به یک انبار است و کد آن در سطح انبار یکتاست.
 */

import { InventoryError } from './errors.js';

/** موجودیت موقعیت. */
export interface Location {
  readonly id: string;
  readonly warehouseId: string;
  readonly code: string;
  readonly name: string;
  readonly createdAt: Date;
}

/** ورودی ساخت موقعیت. */
export interface CreateLocationInput {
  readonly id: string;
  readonly warehouseId: string;
  readonly code: string;
  readonly name: string;
  readonly createdAt: Date;
}

/** الگوی کد موقعیت. */
const LOCATION_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$/;

/** اعتبارسنجی کد موقعیت. */
export function assertLocationCode(code: string): void {
  if (typeof code !== 'string' || !LOCATION_CODE_PATTERN.test(code)) {
    throw new InventoryError(
      'INVALID_LOCATION_CODE',
      `کد موقعیت نامعتبر است: ${code}`,
    );
  }
}

/** اعتبارسنجی نام موقعیت. */
export function assertLocationName(name: string): void {
  if (typeof name !== 'string' || name.trim().length === 0 || name.length > 200) {
    throw new InventoryError(
      'INVALID_LOCATION_NAME',
      'نام موقعیت نامعتبر است (۱ تا ۲۰۰ کاراکتر).',
    );
  }
}

/** ساخت موقعیت با اعتبارسنجی. */
export function createLocation(input: CreateLocationInput): Location {
  assertLocationCode(input.code);
  assertLocationName(input.name);
  return {
    id: input.id,
    warehouseId: input.warehouseId,
    code: input.code,
    name: input.name.trim(),
    createdAt: input.createdAt,
  };
}
