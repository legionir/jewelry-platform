/** Consumer-discovery schemas. */
import { z } from 'zod';

export const searchSellersQuerySchema = z.object({
  q: z.string().max(200).optional(),
  city: z.string().max(60).optional(),
  capability: z.string().max(40).optional(),
  verified: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

export const upsertProfileSchema = z.object({
  displayName: z.string().min(1).max(100),
  city: z.string().min(1).max(60),
  bio: z.string().max(1000).optional(),
  capabilities: z.array(z.string().min(1).max(40)).max(10).optional(),
});

export const createInquirySchema = z.object({
  sellerOrganizationId: z.string().min(1).max(100),
  listingRef: z.string().min(1).max(200).nullable().optional(),
  message: z.string().min(1).max(2000),
  contact: z.string().min(1).max(200),
  consentGiven: z.boolean(),
});

export const answerInquirySchema = z.object({
  message: z.string().min(1).max(2000),
});

export const addFavoriteSchema = z.object({
  kind: z.enum(['seller', 'listing']),
  refId: z.string().min(1).max(200),
});

export const removeFavoriteQuerySchema = z.object({
  kind: z.enum(['seller', 'listing']),
  refId: z.string().min(1).max(200),
});

export const submitModerationSchema = z.object({
  targetType: z.enum(['seller', 'listing', 'inquiry']),
  targetOrgId: z.string().min(1).max(100),
  targetId: z.string().min(1).max(200),
  reason: z.string().min(1).max(1000),
  reporterContact: z.string().min(1).max(200).nullable().optional(),
});

export const reviewModerationSchema = z.object({
  action: z.enum(['action', 'dismiss']),
});

export const overdueQuerySchema = z.object({
  overdueOnly: z.enum(['true', 'false']).optional(),
});
