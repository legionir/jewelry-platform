/** Pricing ports. */
import type { PriceList, PricingRule, PriceSnapshot } from '../domain/pricing.js';
export interface IdGenerator { generate(): string; }
export interface Clock { now(): Date; }
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };
export interface PriceListRepository {
  create(l: PriceList): Promise<PriceList>;
  findById(org: string, id: string): Promise<PriceList | null>;
  findByCode(org: string, code: string): Promise<PriceList | null>;
  list(org: string): Promise<PriceList[]>;
}
export interface RuleRepository {
  create(r: PricingRule): Promise<PricingRule>;
  listByList(org: string, priceListId: string): Promise<PricingRule[]>;
  activeAt(org: string, priceListId: string, skuId: string, at: Date): Promise<PricingRule | null>;
}
export interface SnapshotRepository { create(s: PriceSnapshot): Promise<PriceSnapshot>; }
