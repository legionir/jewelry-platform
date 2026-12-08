/**
 * Pricing — لیست قیمت، قانون versioned، snapshot.
 *
 * هر قانون تاریخ اثر دارد (effectiveFrom/To) و نسخه مستقل (ruleVersion).
 * فاکتور/سند فروش snapshot قانون (ruleId+ruleVersion+price) را نگه می‌دارد؛
 * تغییر قانون بعدی اسناد قبلی را تغییر نمی‌دهد. لیست می‌تواند عمومی یا
 * اختصاصی یک مشتری (customerOrganizationId) باشد.
 */
import { InvalidRuleError } from './errors.js';
import { assertPositiveMoney } from './money.js';

export interface PriceList {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly customerOrganizationId: string | null;
  readonly isActive: boolean;
  readonly version: number;
  readonly createdAt: Date;
}

export interface PricingRule {
  readonly id: string;
  readonly organizationId: string;
  readonly priceListId: string;
  readonly skuId: string;
  readonly unitPriceRial: string;
  readonly effectiveFrom: Date;
  readonly effectiveTo: Date | null;
  readonly ruleVersion: number;
  readonly createdAt: Date;
}

export interface PriceSnapshot {
  readonly id: string;
  readonly organizationId: string;
  readonly priceListId: string;
  readonly ruleId: string;
  readonly ruleVersion: number;
  readonly skuId: string;
  readonly unitPriceRial: string;
  readonly snapshotAt: Date;
  /** شناسه مشاهده نرخ مبنا (اختیاری؛ DATA_MODEL section 7). */
  readonly rateObservationId: string | null;
}

export function createPriceList(input: {
  id: string; organizationId: string; code: string; name: string;
  customerOrganizationId?: string | null; now: Date;
}): PriceList {
  if (input.code.trim().length === 0 || input.name.trim().length === 0) {
    throw new InvalidRuleError('کد و نام لیست قیمت الزامی است.');
  }
  return {
    id: input.id, organizationId: input.organizationId, code: input.code,
    name: input.name, customerOrganizationId: input.customerOrganizationId ?? null,
    isActive: true, version: 1, createdAt: input.now,
  };
}

export function createPricingRule(input: {
  id: string; organizationId: string; priceListId: string; skuId: string;
  unitPriceRial: string; effectiveFrom: Date; effectiveTo?: Date | null;
  ruleVersion: number; now: Date;
}): PricingRule {
  const price = assertPositiveMoney(input.unitPriceRial, 'unitPriceRial');
  if (input.effectiveTo !== null && input.effectiveTo !== undefined && input.effectiveTo <= input.effectiveFrom) {
    throw new InvalidRuleError('پایان اثر باید بعد از شروع اثر باشد.');
  }
  return {
    id: input.id, organizationId: input.organizationId, priceListId: input.priceListId,
    skuId: input.skuId, unitPriceRial: price, effectiveFrom: input.effectiveFrom,
    effectiveTo: input.effectiveTo ?? null, ruleVersion: input.ruleVersion, createdAt: input.now,
  };
}

export function snapshotRule(rule: PricingRule, input: { id: string; now: Date; rateObservationId?: string | null }): PriceSnapshot {
  return {
    id: input.id, organizationId: rule.organizationId, priceListId: rule.priceListId,
    ruleId: rule.id, ruleVersion: rule.ruleVersion, skuId: rule.skuId,
    unitPriceRial: rule.unitPriceRial, snapshotAt: input.now,
    rateObservationId: input.rateObservationId ?? null,
  };
}
