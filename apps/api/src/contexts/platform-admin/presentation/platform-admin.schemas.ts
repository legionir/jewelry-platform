/** Platform-admin schemas. */
import { z } from 'zod';

export const syncTenantSchema = z.object({
  organizationId: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  planCode: z.string().min(1).max(50).nullable().optional(),
});

export const tenantListQuerySchema = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export const suspendTenantSchema = z.object({
  reason: z.string().min(1).max(500),
});

export const openTicketSchema = z.object({
  subject: z.string().min(1).max(200),
  message: z.string().min(1).max(5000),
  priority: z.enum(['low', 'normal', 'high']).nullable().optional(),
});

export const noteTicketSchema = z.object({
  message: z.string().min(1).max(2000),
});

export const resolveTicketSchema = z.object({
  resolution: z.string().min(1).max(2000),
});

export const setProviderStatusSchema = z.object({
  status: z.enum(['up', 'degraded', 'down', 'unknown']),
  message: z.string().max(500).nullable().optional(),
});

export const replayOutboxSchema = z.object({
  ids: z.array(z.string().min(1).max(100)).min(1).max(100),
});

export const auditQuerySchema = z.object({
  actorOrg: z.string().max(100).optional(),
  action: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});
