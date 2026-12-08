/** Consumer-discovery ports. */
import type { Favorite } from '../domain/favorite.js';
import type { Inquiry } from '../domain/inquiry.js';
import type { ModerationReport } from '../domain/moderation.js';
import type { SellerProfile } from '../domain/seller-profile.js';

export interface IdGenerator { generate(): string; }
export interface Clock { now(): Date; }
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };

export interface SellerProfileRepository {
  upsert(profile: SellerProfile): Promise<SellerProfile>;
  findByOrg(organizationId: string): Promise<SellerProfile | null>;
  list(): Promise<SellerProfile[]>;
}

export interface InquiryRepository {
  create(inquiry: Inquiry): Promise<Inquiry>;
  findById(id: string): Promise<Inquiry | null>;
  listBySeller(sellerOrganizationId: string): Promise<Inquiry[]>;
  update(inquiry: Inquiry): Promise<Inquiry>;
}

export interface FavoriteRepository {
  add(favorite: Favorite): Promise<Favorite>;
  find(consumerKey: string, kind: string, refId: string): Promise<Favorite | null>;
  remove(id: string): Promise<void>;
  listByConsumer(consumerKey: string): Promise<Favorite[]>;
}

export interface ModerationRepository {
  create(report: ModerationReport): Promise<ModerationReport>;
  findById(id: string): Promise<ModerationReport | null>;
  listByTargetOrg(targetOrgId: string): Promise<ModerationReport[]>;
  update(report: ModerationReport): Promise<ModerationReport>;
}
