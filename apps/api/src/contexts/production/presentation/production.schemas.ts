/** Production schemas (extracted to keep route file under 600 lines). */

import { z } from 'zod';

export const ISO_DATE = z.string().datetime({ offset: true });

export const createOrderSchema = z.object({
  code: z.string().min(1).max(50),
  productId: z.string().min(1),
  quantity: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
  requestedDate: ISO_DATE,
  promisedDate: ISO_DATE.nullable().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export const statusSchema = z.enum(['draft', 'released', 'in_progress', 'completed', 'closed', 'cancelled']);

export const bomComponentSchema = z.object({
  componentId: z.string().min(1),
  quantity: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
  unit: z.enum(['g', 'mg', 'carat', 'piece', 'mm']),
  scrapRate: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
});

export const routingOperationSchema = z.object({
  sequence: z.number().int().positive(),
  operationType: z.enum([
    'casting',
    'sawing',
    'filing',
    'soldering',
    'setting',
    'polishing',
    'plating',
    'assembly',
    'quality_check',
    'packaging',
  ]),
  workCenterId: z.string().min(1),
  standardMinutes: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
  setupMinutes: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
});

export const createBomSchema = z.object({
  productId: z.string().min(1),
  version: z.number().int().positive(),
  components: z.array(bomComponentSchema).min(1),
  validFrom: ISO_DATE,
  validTo: ISO_DATE.nullable().optional(),
  createdBy: z.string().min(1),
});

export const createRoutingSchema = z.object({
  productId: z.string().min(1),
  version: z.number().int().positive(),
  operations: z.array(routingOperationSchema).min(1),
  validFrom: ISO_DATE,
  validTo: ISO_DATE.nullable().optional(),
  createdBy: z.string().min(1),
});

export const nextVersionSchema = z.object({
  components: z.array(bomComponentSchema).min(1).optional(),
  operations: z.array(routingOperationSchema).min(1).optional(),
  validFrom: ISO_DATE,
  createdBy: z.string().min(1),
});

export const planningQuerySchema = z.object({
  workCenterCapacities: z
    .record(z.string(), z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/))
    .optional(),
});

export const karigarTypeSchema = z.enum(['karigar', 'contractor']);
export const operationTypeSchema = z.enum([
  'casting',
  'sawing',
  'filing',
  'soldering',
  'setting',
  'polishing',
  'plating',
  'assembly',
  'quality_check',
  'packaging',
]);
export const decimalSchema = z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/);
export const rateUnitSchema = z.enum(['g', 'piece', 'hour']);

export const createKarigarSchema = z.object({
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(200),
  type: karigarTypeSchema,
  phone: z.string().max(30).nullable().optional(),
  skills: z.array(operationTypeSchema).optional(),
});

export const listKarigarsQuerySchema = z.object({
  type: karigarTypeSchema.optional(),
  skill: operationTypeSchema.optional(),
  active: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().positive().optional(),
  offset: z.coerce.number().int().nonnegative().optional(),
});

export const setKarigarRateSchema = z.object({
  operationType: operationTypeSchema,
  amount: decimalSchema,
  unit: rateUnitSchema,
  effectiveFrom: ISO_DATE,
  validTo: ISO_DATE.nullable().optional(),
});

export const createWorkOrderSchema = z.object({
  code: z.string().min(1).max(50),
});

export const listWorkOrdersQuerySchema = z.object({
  status: z.enum(['draft', 'released', 'in_progress', 'completed', 'cancelled']).optional(),
  productionOrderId: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().optional(),
  offset: z.coerce.number().int().nonnegative().optional(),
});

export const assignOperationSchema = z.object({
  karigarId: z.string().min(1),
});

export const operationStatusSchema = z.object({
  to: z.enum(['in_progress', 'completed']),
});

export const cancelSchema = z.object({
  reason: z.string().min(1).max(2000),
});

export const createJobTicketSchema = z.object({
  code: z.string().min(1).max(50),
  karigarId: z.string().min(1),
});

export const listJobTicketsQuerySchema = z.object({
  status: z.enum(['open', 'closed', 'cancelled']).optional(),
  workOrderId: z.string().min(1).optional(),
  karigarId: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().optional(),
  offset: z.coerce.number().int().nonnegative().optional(),
});

export const materialIssueSchema = z.object({
  materialId: z.string().min(1),
  description: z.string().max(500).nullable().optional(),
  quantity: decimalSchema,
});

export const materialReturnSchema = z.object({
  lineId: z.string().min(1),
  quantity: decimalSchema,
});

export const closeJobTicketSchema = z.object({
  reason: z.string().max(2000).nullable().optional(),
});

export const recordMaterialTransactionSchema = z.object({
  lineId: z.string().min(1),
  type: z.enum(['consumption', 'scrap']),
  quantity: decimalSchema,
  idempotencyKey: z.string().min(1),
});

export const recordQcSchema = z.object({
  quantity: decimalSchema,
  disposition: z.enum(['accepted', 'rejected']),
  notes: z.string().max(2000).nullable().optional(),
  inspectedBy: z.string().min(1),
});

export const postFinishedGoodsReceiptSchema = z.object({
  qcRecordId: z.string().min(1),
  idempotencyKey: z.string().min(1).optional(),
});
