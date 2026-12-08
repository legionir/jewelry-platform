/** Pricing in-memory repos (tenant-scoped). */
import type { PriceList, PricingRule, PriceSnapshot } from '../domain/pricing.js';
import type { PriceListRepository, RuleRepository, SnapshotRepository } from '../application/ports.js';

export class InMemoryPriceListRepository implements PriceListRepository {
  private readonly items = new Map<string, PriceList>();
  async create(l: PriceList): Promise<PriceList> { this.items.set(l.id, l); return l; }
  async findById(org: string, id: string): Promise<PriceList | null> {
    const f = this.items.get(id);
    return f !== undefined && f.organizationId === org ? f : null;
  }
  async findByCode(org: string, code: string): Promise<PriceList | null> {
    for (const l of this.items.values()) {
      if (l.organizationId === org && l.code === code) return l;
    }
    return null;
  }
  async list(org: string): Promise<PriceList[]> {
    return [...this.items.values()].filter((l) => l.organizationId === org);
  }
}

export class InMemoryRuleRepository implements RuleRepository {
  private readonly items = new Map<string, PricingRule>();
  async create(r: PricingRule): Promise<PricingRule> { this.items.set(r.id, r); return r; }
  async listByList(org: string, priceListId: string): Promise<PricingRule[]> {
    return [...this.items.values()].filter((r) => r.organizationId === org && r.priceListId === priceListId);
  }
  async activeAt(org: string, priceListId: string, skuId: string, at: Date): Promise<PricingRule | null> {
    const cands = [...this.items.values()].filter((r) =>
      r.organizationId === org && r.priceListId === priceListId && r.skuId === skuId &&
      r.effectiveFrom <= at && (r.effectiveTo === null || at < r.effectiveTo));
    cands.sort((a, b) => b.ruleVersion - a.ruleVersion);
    return cands[0] ?? null;
  }
}

export class InMemorySnapshotRepository implements SnapshotRepository {
  private readonly items = new Map<string, PriceSnapshot>();
  async create(s: PriceSnapshot): Promise<PriceSnapshot> { this.items.set(s.id, s); return s; }
}
