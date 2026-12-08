/** Pricing schemas. */
import { z } from 'zod';
export const decimalSchema = z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/);
export const createListSchema = z.object({
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(200),
  customerOrganizationId: z.string().min(1).nullable().optional(),
});
export const addRuleSchema = z.object({
  skuId: z.string().min(1),
  unitPriceRial: decimalSchema,
  effectiveFrom: z.string().datetime(),
  effectiveTo: z.string().datetime().nullable().optional(),
});
export const snapshotQuerySchema = z.object({
  priceListId: z.string().min(1),
  skuId: z.string().min(1),
  at: z.string().datetime().optional(),
  rateObservationId: z.string().min(1).nullable().optional(),
});
