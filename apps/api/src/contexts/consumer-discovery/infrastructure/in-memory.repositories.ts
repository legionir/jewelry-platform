/** Consumer-discovery in-memory repos (seller-scoped where relevant). */
import type { Favorite } from '../domain/favorite.js';
import type { Inquiry } from '../domain/inquiry.js';
import type { ModerationReport } from '../domain/moderation.js';
import type { SellerProfile } from '../domain/seller-profile.js';
import type { FavoriteRepository, InquiryRepository, ModerationRepository, SellerProfileRepository } from '../application/ports.js';

export class InMemorySellerProfileRepository implements SellerProfileRepository {
  private readonly items = new Map<string, SellerProfile>();
  async upsert(profile: SellerProfile): Promise<SellerProfile> {
    const existing = this.items.get(profile.organizationId);
    if (existing !== undefined) {
      existing.displayName = profile.displayName;
      existing.city = profile.city;
      existing.bio = profile.bio;
      existing.capabilities = profile.capabilities;
      existing.updatedAt = profile.updatedAt;
      return existing;
    }
    this.items.set(profile.organizationId, profile);
    return profile;
  }
  async findByOrg(organizationId: string): Promise<SellerProfile | null> {
    return this.items.get(organizationId) ?? null;
  }
  async list(): Promise<SellerProfile[]> {
    return [...this.items.values()];
  }
}

export class InMemoryInquiryRepository implements InquiryRepository {
  private readonly items = new Map<string, Inquiry>();
  async create(inquiry: Inquiry): Promise<Inquiry> { this.items.set(inquiry.id, inquiry); return inquiry; }
  async findById(id: string): Promise<Inquiry | null> { return this.items.get(id) ?? null; }
  async listBySeller(sellerOrganizationId: string): Promise<Inquiry[]> {
    return [...this.items.values()].filter((q) => q.sellerOrganizationId === sellerOrganizationId);
  }
  async update(inquiry: Inquiry): Promise<Inquiry> { this.items.set(inquiry.id, inquiry); return inquiry; }
}

export class InMemoryFavoriteRepository implements FavoriteRepository {
  private readonly items = new Map<string, Favorite>();
  async add(favorite: Favorite): Promise<Favorite> { this.items.set(favorite.id, favorite); return favorite; }
  async find(consumerKey: string, kind: string, refId: string): Promise<Favorite | null> {
    for (const f of this.items.values()) {
      if (f.consumerKey === consumerKey && f.kind === kind && f.refId === refId) return f;
    }
    return null;
  }
  async remove(id: string): Promise<void> { this.items.delete(id); }
  async listByConsumer(consumerKey: string): Promise<Favorite[]> {
    return [...this.items.values()].filter((f) => f.consumerKey === consumerKey);
  }
}

export class InMemoryModerationRepository implements ModerationRepository {
  private readonly items = new Map<string, ModerationReport>();
  async create(report: ModerationReport): Promise<ModerationReport> { this.items.set(report.id, report); return report; }
  async findById(id: string): Promise<ModerationReport | null> { return this.items.get(id) ?? null; }
  async listByTargetOrg(targetOrgId: string): Promise<ModerationReport[]> {
    return [...this.items.values()].filter((r) => r.targetOrgId === targetOrgId);
  }
  async update(report: ModerationReport): Promise<ModerationReport> { this.items.set(report.id, report); return report; }
}
