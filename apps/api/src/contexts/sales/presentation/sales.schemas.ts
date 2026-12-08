/**
 * Sales — zod schemas مشترک (زیر ۶۰۰ خط نگه داشتن routes).
 */
import { z } from 'zod';

/** اعشار غیرمنفی. */
export const decimalSchema = z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/);

export const shipmentLineSchema = z.object({
  lineId: z.string().min(1),
  skuId: z.string().min(1),
  orderedQuantity: decimalSchema,
  shippedQuantity: decimalSchema,
  unitPriceRial: decimalSchema,
});

export const recordShipmentSchema = z.object({
  buyerOrganizationId: z.string().min(1),
  salesOrderId: z.string().min(1),
  sourcePurchaseOrderId: z.string().min(1),
  code: z.string().min(1).max(50),
  lines: z.array(shipmentLineSchema).min(1),
});

export const listShipmentsQuerySchema = z.object({
  status: z.enum(['draft', 'shipped', 'partially_delivered', 'delivered', 'disputed', 'closed', 'cancelled']).optional(),
  buyerOrganizationId: z.string().min(1).optional(),
  salesOrderId: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().max(500).optional(),
  offset: z.coerce.number().int().min(0).max(100000).optional(),
});

export const transitionShipmentSchema = z.object({
  to: z.enum(['shipped', 'partially_delivered', 'delivered', 'disputed', 'closed', 'cancelled']),
  reason: z.string().max(2000).nullable().optional(),
});

export const recordReturnSchema = z.object({
  code: z.string().min(1).max(50),
  lines: z.array(z.object({ lineId: z.string().min(1), quantity: decimalSchema })).min(1),
  reason: z.string().min(1).max(2000),
});
