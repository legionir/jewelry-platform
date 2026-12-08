/** Documents schemas. */
import { z } from 'zod';

export const createTemplateSchema = z.object({
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(200),
});

export const addVersionSchema = z.object({
  schema: z.string().min(2).max(20000),
  effectiveFrom: z.string().datetime(),
  effectiveTo: z.string().datetime().nullable().optional(),
});

export const versionsQuerySchema = z.object({
  at: z.string().datetime().optional(),
});

export const uploadFileSchema = z.object({
  ownerType: z.enum(['party', 'catalog', 'order', 'organization']),
  ownerId: z.string().min(1).max(100),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100),
  contentBase64: z.string().min(1).max(15 * 1024 * 1024),
  templateId: z.string().min(1).nullable().optional(),
  idempotencyKey: z.string().min(1).max(100).nullable().optional(),
  uploadedBy: z.string().min(1).max(100).nullable().optional(),
  isPrivate: z.boolean().optional(),
});

export const listFilesQuerySchema = z.object({
  ownerType: z.enum(['party', 'catalog', 'order', 'organization']),
  ownerId: z.string().min(1),
});

export const fileUrlQuerySchema = z.object({
  expiresIn: z.coerce.number().int().min(60).max(86400).optional(),
});
