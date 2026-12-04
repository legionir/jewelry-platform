/**
 * Inventory context — موجودیت انبار (Warehouse).
 *
 * انبار متعلق به یک سازمان است و شامل موقعیت‌ها (locations) و لات‌ها (lots)
 * می‌باشد. کد انبار یکتا در سطح سازمان است.
 */

import { InventoryError } from './errors.js';

/** موجودیت انبار. */
export interface Warehouse {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
}

/** ورودی ساخت انبار. */
export interface CreateWarehouseInput {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly createdAt: Date;
}

/** الگوی کد انبار: حروف/اعداد/خط تیره، ۱ تا ۵۰ کاراکتر. */
const WAREHOUSE_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$/;

/** اعتبارسنجی کد انبار. */
export function assertWarehouseCode(code: string): void {
  if (typeof code !== 'string' || !WAREHOUSE_CODE_PATTERN.test(code)) {
    throw new InventoryError(
      'INVALID_WAREHOUSE_CODE',
      `کد انبار نامعتبر است: ${code}`,
    );
  }
}

/** اعتبارسنجی نام انبار. */
export function assertWarehouseName(name: string): void {
  if (typeof name !== 'string' || name.trim().length === 0 || name.length > 200) {
    throw new InventoryError(
      'INVALID_WAREHOUSE_NAME',
      'نام انبار نامعتبر است (۱ تا ۲۰۰ کاراکتر).',
    );
  }
}

/** ساخت انبار با اعتبارسنجی. */
export function createWarehouse(input: CreateWarehouseInput): Warehouse {
  assertWarehouseCode(input.code);
  assertWarehouseName(input.name);
  return {
    id: input.id,
    organizationId: input.organizationId,
    code: input.code,
    name: input.name.trim(),
    isActive: true,
    createdAt: input.createdAt,
  };
}
