/** Reporting schemas. */
import { z } from 'zod';

export const runReportQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).optional(),
  offset: z.coerce.number().int().min(0).optional(),
}).passthrough();

export const requestExportSchema = z.object({
  reportCode: z.string().min(1).max(100),
  params: z.record(z.string(), z.string().max(500)).default({}),
  format: z.enum(['csv', 'json']),
  idempotencyKey: z.string().min(1).max(100).nullable().optional(),
});

export const recordProjectionSchema = z.object({
  code: z.string().min(1).max(100),
  columns: z.array(z.string().min(1).max(100)).min(1).max(50),
  rows: z.array(z.record(z.string(), z.unknown())).max(2000),
});
