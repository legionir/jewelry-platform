/**
 * Procurement — use case «ساخت سفارش خرید» در وضعیت draft.
 *
 * سفارش خرید می‌تواند از روی یک نقل‌قول پذیرفته‌شده (منبع پیشنهادی) یا با
 * ورود دستی خطوط (بدون منبع) ساخته شود. قیمت هر خط از نقل‌قول مال یا از
 * ورودی گرفته و snapshot می‌شود.
 *
 * اسناد دوطرفه: همزمان با ساخت سفارش خرید در دفتر خریدار، آینهٔ آن به‌صورت
 * یک SalesOrder مستقل در دفتر فروشنده ساخته می‌شود تا هر طرف سند و دفتر
 * مستقل خود را داشته باشد.
 */

import { createPurchaseOrder, type PurchaseOrder } from '../domain/purchase-order.js';
import { createSalesOrderFromPurchaseOrder, type SalesOrder } from '../domain/sales-order.js';
import { DocumentNotFoundError, DuplicateDocumentCodeError, InvalidDocumentStateError } from '../domain/errors.js';
import type { Clock, IdGenerator, PurchaseOrderRepository, QuotationRepository, SalesOrderRepository } from './ports.js';

/** وابستگی‌های use case ساخت سفارش خرید. */
export interface CreatePurchaseOrderDeps {
  purchaseOrderRepository: PurchaseOrderRepository;
  salesOrderRepository?: SalesOrderRepository;
  quotationRepository: QuotationRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ساخت سفارش خرید. */
export interface CreatePurchaseOrderInput {
  organizationId: string;
  supplierOrganizationId: string;
  code: string;
  sourceQuotationId?: string | null;
  expectedDeliveryDate?: Date | null;
  notes?: string | null;
  lines?: {
    skuId: string;
    quantity: string;
    unitPriceRial: string;
  }[];
}

/** ساخت سفارش خرید در وضعیت draft (و آینهٔ آن در دفتر فروشنده). */
export async function createPurchaseOrderUseCase(
  deps: CreatePurchaseOrderDeps,
  input: CreatePurchaseOrderInput,
): Promise<PurchaseOrder> {
  const existing = await deps.purchaseOrderRepository.findByCode(input.organizationId, input.code);
  if (existing !== null) {
    throw new DuplicateDocumentCodeError('PurchaseOrder', input.code);
  }

  let lines: { lineId: string; skuId: string; quantity: string; unitPriceRial: string }[];
  let sourceRfqId: string | null = null;
  const sourceQuotationId: string | null = input.sourceQuotationId ?? null;

  if (input.sourceQuotationId != null) {
    const quotation = await deps.quotationRepository.findByIdAsParty(input.organizationId, input.sourceQuotationId);
    if (quotation === null) {
      throw new DocumentNotFoundError('Quotation', input.sourceQuotationId);
    }
    if (quotation.status !== 'accepted') {
      throw new InvalidDocumentStateError('سفارش خرید فقط از نقل‌قول پذیرفته‌شده قابل ساخت است.');
    }
    lines = quotation.lines.map((l) => ({
      lineId: deps.idGenerator.generate(),
      skuId: l.skuId,
      quantity: l.quantity,
      unitPriceRial: l.unitPriceRial,
    }));
    sourceRfqId = quotation.rfqId;
  } else {
    if (input.lines === undefined || input.lines.length === 0) {
      throw new InvalidDocumentStateError('سفارش خرید دستی نیازمند حداقل یک خط است.');
    }
    lines = input.lines.map((line) => ({
      lineId: deps.idGenerator.generate(),
      skuId: line.skuId,
      quantity: line.quantity,
      unitPriceRial: line.unitPriceRial,
    }));
  }

  const order = createPurchaseOrder({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    supplierOrganizationId: input.supplierOrganizationId,
    code: input.code,
    sourceQuotationId,
    sourceRfqId,
    expectedDeliveryDate: input.expectedDeliveryDate ?? null,
    notes: input.notes ?? null,
    lines,
    createdAt: deps.clock.now(),
  });
  const saved = await deps.purchaseOrderRepository.create(order);

  if (deps.salesOrderRepository !== undefined) {
    const mirror: SalesOrder = createSalesOrderFromPurchaseOrder(saved, deps.idGenerator.generate());
    await deps.salesOrderRepository.create(mirror);
  }
  return saved;
}