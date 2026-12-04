/**
 * Inventory context — لات (Lot).
 *
 * لات یک موجودی قابل‌توزین است که در یک موقعیت از یک انبار نگهداری می‌شود.
 * هر لات یا به skuId (کالای کاتالوگ) یا به metalAccountId (حساب فلز gold-ledger)
 * متصل است. وزن به‌صورت string (NUMERIC(20,6) گرم) و عیار integer بر مبنای ۱۰۰۰.
 * موجودی لات = مجموع (in) منهای مجموع (out) حرکات آن؛ رزروهای active از موجودی
 * قابل‌استفاده کم می‌کنند ولی حرکت فیزیکی ثبت نمی‌کنند.
 */

import { InventoryError } from './errors.js';
import { formatWeightG, parseWeightG } from './weight.js';

/** منبع اتصال لات: یا SKU کاتالوگ یا حساب فلز. */
export type LotSource = 'sku' | 'metal_account';

/** موجودیت لات. */
export interface Lot {
  readonly id: string;
  readonly organizationId: string;
  readonly sourceType: LotSource;
  readonly sourceId: string;
  readonly locationId: string;
  readonly weightG: string;
  readonly fineness: number;
  readonly createdAt: Date;
}

/** ورودی ساخت لات. */
export interface CreateLotInput {
  readonly id: string;
  readonly organizationId: string;
  /** یکی از skuId یا metalAccountId؛ metalAccountId مقدم است. */
  readonly skuId?: string;
  readonly metalAccountId?: string;
  readonly locationId: string;
  readonly weightG: string;
  readonly fineness: number;
  readonly createdAt: Date;
}

/** عیار باید integer بین ۱ و ۱۰۰۰ باشد. */
export function assertFineness(fineness: number): void {
  if (!Number.isInteger(fineness) || fineness < 1 || fineness > 1000) {
    throw new InventoryError(
      'INVALID_FINENESS',
      `عیار نامعتبر است (باید بین 1 و 1000 باشد): ${fineness}`,
    );
  }
}

/** ساخت لات با اعتبارسنجی منبع، وزن و عیار. */
export function createLot(input: CreateLotInput): Lot {
  let sourceType: LotSource;
  let sourceId: string;
  if (input.metalAccountId !== undefined && input.metalAccountId.length > 0) {
    sourceType = 'metal_account';
    sourceId = input.metalAccountId;
  } else if (input.skuId !== undefined && input.skuId.length > 0) {
    sourceType = 'sku';
    sourceId = input.skuId;
  } else {
    throw new InventoryError(
      'INVALID_LOT_SOURCE',
      'لات باید به skuId یا metalAccountId متصل باشد.',
    );
  }
  // اعتبارسنجی وزن (معتبر بودن قالب) بدون تغییر مقدار.
  const weightMicro = parseWeightG(input.weightG);
  assertFineness(input.fineness);
  return {
    id: input.id,
    organizationId: input.organizationId,
    sourceType,
    sourceId,
    locationId: input.locationId,
    weightG: formatWeightG(weightMicro),
    fineness: input.fineness,
    createdAt: input.createdAt,
  };
}