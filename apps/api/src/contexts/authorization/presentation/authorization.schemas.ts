/** Authorization presentation - zod schemas. */
import { z } from 'zod';

export const roleQuerySchema = z.object({
  role: z.string().min(1),
});

export const requestApprovalSchema = z.object({
  action: z.string().min(1),
  payload: z.record(z.unknown()).optional(),
  requestedBy: z.string().min(1),
});

export const decideApprovalSchema = z.object({
  decidedBy: z.string().min(1),
  decision: z.enum(['approve', 'reject']),
  reason: z.string().nullable().optional(),
});

export const approvalsQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'expired']).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});
