/**
 * Sales context — موجودیت مرجوعی فروش (SalesReturn).
 *
 * مرجوعی همیشه به یک محموله (shipment) و خط آن متصل است؛ اثر آن قابل ردیابی
 * است و سند اولیه immutable می‌ماند. جمع مرجوعی هر خط هرگز از جمع ارسال‌شده
 * همان خط بیشتر نمی‌شود.
 */

import { InvalidDocumentStateError } from './errors.js';
import { assertPositiveMoney, multiplyMoney, sumMoney } from './money.js';
import type { SalesShipment } from './sales-shipment.js';

/** یک خط مرجوعی فروش. */
export interface SalesReturnLine {
  readonly lineId: string;
  readonly skuId: string;
  readonly quantity: string;
  readonly unitPriceRial: string;
  readonly totalRial: string;
}

/** موجودیت مرجوعی فروش. */
export interface SalesReturn {
  readonly id: string;
  readonly organizationId: string;
  readonly shipmentId: string;
  readonly salesOrderId: string;
  readonly code: string;
  readonly lines: readonly SalesReturnLine[];
  readonly totalRial: string;
  readonly reason: string;
  readonly returnedAt: Date;
  readonly version: number;
}

/** ورودی ثبت مرجوعی. */
export interface CreateSalesReturnInput {
  readonly id: string;
  readonly organizationId: string;
  readonly shipment: SalesShipment;
  readonly code: string;
  readonly lines: readonly { lineId: string; quantity: string }[];
  readonly reason: string;
  readonly now: Date;
}

/** ساخت مرجوعی با کنترل سقف ارسال. */
export function createSalesReturn(input: CreateSalesReturnInput): SalesReturn {
  if (input.reason.trim().length === 0) {
    throw new InvalidDocumentStateError('مرجوعی فروش نیازمند دلیل ثبت‌شده است.');
  }
  if (input.shipment.organizationId !== input.organizationId) {
    throw new InvalidDocumentStateError('محموله متعلق به این سازمان نیست.');
  }
  if (input.shipment.status === 'draft' || input.shipment.status === 'cancelled') {
    throw new InvalidDocumentStateError('مرجوعی روی محموله draft/cancelled مجاز نیست.');
  }
  const lines: SalesReturnLine[] = input.lines.map((l) => {
    const shipLine = input.shipment.lines.find((s) => s.lineId === l.lineId);
    if (shipLine === undefined) {
      throw new InvalidDocumentStateError(`خط ${l.lineId} در محموله یافت نشد.`);
    }
    const qty = assertPositiveMoney(l.quantity, 'quantity');
    return {
      lineId: shipLine.lineId,
      skuId: shipLine.skuId,
      quantity: qty,
      unitPriceRial: shipLine.unitPriceRial,
      totalRial: multiplyMoney(qty, shipLine.unitPriceRial),
    };
  });
  const totalRial = sumMoney(lines.map((l) => l.totalRial));
  return {
    id: input.id,
    organizationId: input.organizationId,
    shipmentId: input.shipment.id,
    salesOrderId: input.shipment.salesOrderId,
    code: input.code,
    lines,
    totalRial,
    reason: input.reason,
    returnedAt: input.now,
    version: 1,
  };
}
