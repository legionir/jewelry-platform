/** Consumer-discovery use cases. */
import { answerInquiry, closeInquiry, createInquiry, isOverdue } from '../domain/inquiry.js';
import { createFavorite } from '../domain/favorite.js';
import { reviewModerationReport, submitModerationReport } from '../domain/moderation.js';
import { createSellerProfile, matchesSeller } from '../domain/seller-profile.js';
import { DuplicateFavoriteError, FavoriteNotFoundError, InquiryNotFoundError, ModerationNotFoundError, SellerNotFoundError } from '../domain/errors.js';
import type { Clock, FavoriteRepository, IdGenerator, InquiryRepository, ModerationRepository, SellerProfileRepository } from './ports.js';

export interface DiscoveryDeps {
  sellers: SellerProfileRepository;
  inquiries: InquiryRepository;
  favorites: FavoriteRepository;
  moderation: ModerationRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

export async function upsertSellerProfileUseCase(deps: DiscoveryDeps, input: {
  organizationId: string; displayName: string; city: string; bio?: string | undefined; capabilities?: string[] | undefined;
}) {
  const profile = createSellerProfile({
    organizationId: input.organizationId, displayName: input.displayName,
    city: input.city, bio: input.bio, capabilities: input.capabilities, now: deps.clock.now(),
  });
  return deps.sellers.upsert(profile);
}

export async function searchSellersUseCase(deps: DiscoveryDeps, input: {
  q?: string | undefined; city?: string | undefined; capability?: string | undefined; verified?: boolean | undefined; limit?: number | undefined; offset?: number | undefined;
}) {
  const term = (input.q ?? '').trim().toLowerCase();
  const city = (input.city ?? '').trim().toLowerCase();
  const capability = (input.capability ?? '').trim().toLowerCase();
  const all = await deps.sellers.list();
  const matched = all.filter((p) => {
    if (!matchesSeller(p, term)) return false;
    if (city.length > 0 && p.city.toLowerCase() !== city) return false;
    if (capability.length > 0 && !p.capabilities.includes(capability)) return false;
    if (input.verified !== undefined && p.verified !== input.verified) return false;
    return true;
  });
  const limit = input.limit ?? 20;
  const offset = input.offset ?? 0;
  return { items: matched.slice(offset, offset + limit), total: matched.length };
}

export async function getSellerUseCase(deps: DiscoveryDeps, organizationId: string) {
  const profile = await deps.sellers.findByOrg(organizationId);
  if (profile === null) throw new SellerNotFoundError(organizationId);
  return profile;
}

export async function createInquiryUseCase(deps: DiscoveryDeps, input: {
  sellerOrganizationId: string; consumerKey?: string | null; listingRef?: string | null;
  message: string; contact: string; consentGiven: boolean;
}) {
  const seller = await deps.sellers.findByOrg(input.sellerOrganizationId);
  if (seller === null) throw new SellerNotFoundError(input.sellerOrganizationId);
  const inquiry = createInquiry({
    id: deps.idGenerator.generate(), sellerOrganizationId: input.sellerOrganizationId,
    consumerKey: input.consumerKey === undefined || input.consumerKey === null ? 'anonymous' : input.consumerKey,
    listingRef: input.listingRef ?? null, message: input.message,
    contact: input.contact, consentGiven: input.consentGiven, now: deps.clock.now(),
  });
  return deps.inquiries.create(inquiry);
}

export async function listSellerInquiriesUseCase(deps: DiscoveryDeps, input: {
  sellerOrganizationId: string; overdueOnly?: boolean;
}) {
  const now = deps.clock.now();
  const items = await deps.inquiries.listBySeller(input.sellerOrganizationId);
  const withFlags = items.map((q) => ({ inquiry: q, overdue: isOverdue(q, now) }));
  if (input.overdueOnly === true) return withFlags.filter((w) => w.overdue);
  return withFlags;
}

export async function answerInquiryUseCase(deps: DiscoveryDeps, input: {
  sellerOrganizationId: string; inquiryId: string; message: string;
}) {
  const inquiry = await deps.inquiries.findById(input.inquiryId);
  if (inquiry === null || inquiry.sellerOrganizationId !== input.sellerOrganizationId) {
    throw new InquiryNotFoundError(input.inquiryId);
  }
  const result = answerInquiry(inquiry, { message: input.message, now: deps.clock.now() });
  await deps.inquiries.update(inquiry);
  return { inquiry, withinSla: result.withinSla };
}

export async function closeInquiryUseCase(deps: DiscoveryDeps, input: {
  sellerOrganizationId: string; inquiryId: string;
}) {
  const inquiry = await deps.inquiries.findById(input.inquiryId);
  if (inquiry === null || inquiry.sellerOrganizationId !== input.sellerOrganizationId) {
    throw new InquiryNotFoundError(input.inquiryId);
  }
  closeInquiry(inquiry, deps.clock.now());
  return deps.inquiries.update(inquiry);
}

export async function addFavoriteUseCase(deps: DiscoveryDeps, input: {
  consumerKey: string; kind: string; refId: string;
}) {
  const existing = await deps.favorites.find(input.consumerKey, input.kind, input.refId.trim());
  if (existing !== null) throw new DuplicateFavoriteError();
  const favorite = createFavorite({
    id: deps.idGenerator.generate(), consumerKey: input.consumerKey,
    kind: input.kind, refId: input.refId, now: deps.clock.now(),
  });
  return deps.favorites.add(favorite);
}

export async function removeFavoriteUseCase(deps: DiscoveryDeps, input: {
  consumerKey: string; kind: string; refId: string;
}) {
  const existing = await deps.favorites.find(input.consumerKey, input.kind, input.refId.trim());
  if (existing === null) throw new FavoriteNotFoundError();
  await deps.favorites.remove(existing.id);
}

export async function submitModerationUseCase(deps: DiscoveryDeps, input: {
  targetType: string; targetOrgId: string; targetId: string;
  reason: string; reporterContact?: string | null;
}) {
  const report = submitModerationReport({
    id: deps.idGenerator.generate(), targetType: input.targetType,
    targetOrgId: input.targetOrgId, targetId: input.targetId,
    reason: input.reason, reporterContact: input.reporterContact ?? null, now: deps.clock.now(),
  });
  return deps.moderation.create(report);
}

export async function reviewModerationUseCase(deps: DiscoveryDeps, input: {
  targetOrgId: string; reportId: string; action: 'action' | 'dismiss';
}) {
  const report = await deps.moderation.findById(input.reportId);
  if (report === null || report.targetOrgId !== input.targetOrgId) {
    throw new ModerationNotFoundError(input.reportId);
  }
  reviewModerationReport(report, { action: input.action, now: deps.clock.now() });
  return deps.moderation.update(report);
}
