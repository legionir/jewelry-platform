/** Pricing use cases. */
import { createPriceList, createPricingRule, snapshotRule } from '../domain/pricing.js';
import { DocumentNotFoundError, DuplicateDocumentCodeError } from '../domain/errors.js';
import type { Clock, IdGenerator, PriceListRepository, RuleRepository, SnapshotRepository } from './ports.js';

export interface PricingDeps {
  priceLists: PriceListRepository;
  rules: RuleRepository;
  snapshots: SnapshotRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

export async function createPriceListUseCase(deps: PricingDeps, input: {
  organizationId: string; code: string; name: string; customerOrganizationId?: string | null;
}) {
  const dup = await deps.priceLists.findByCode(input.organizationId, input.code);
  if (dup !== null) throw new DuplicateDocumentCodeError('PriceList', input.code);
  const list = createPriceList({
    id: deps.idGenerator.generate(), organizationId: input.organizationId,
    code: input.code, name: input.name,
    customerOrganizationId: input.customerOrganizationId ?? null, now: deps.clock.now(),
  });
  return deps.priceLists.create(list);
}

export async function addPricingRuleUseCase(deps: PricingDeps, input: {
  organizationId: string; priceListId: string; skuId: string;
  unitPriceRial: string; effectiveFrom: Date; effectiveTo?: Date | null;
}) {
  const list = await deps.priceLists.findById(input.organizationId, input.priceListId);
  if (list === null) throw new DocumentNotFoundError('PriceList', input.priceListId);
  const existing = await deps.rules.listByList(input.organizationId, input.priceListId);
  const nextVersion = existing.filter((r) => r.skuId === input.skuId).length + 1;
  const rule = createPricingRule({
    id: deps.idGenerator.generate(), organizationId: input.organizationId,
    priceListId: input.priceListId, skuId: input.skuId,
    unitPriceRial: input.unitPriceRial, effectiveFrom: input.effectiveFrom,
    effectiveTo: input.effectiveTo ?? null, ruleVersion: nextVersion, now: deps.clock.now(),
  });
  return deps.rules.create(rule);
}

export async function snapshotPriceUseCase(deps: PricingDeps, input: {
  organizationId: string; priceListId: string; skuId: string; at: Date; rateObservationId?: string | null | undefined;
}) {
  const rule = await deps.rules.activeAt(input.organizationId, input.priceListId, input.skuId, input.at);
  if (rule === null) throw new DocumentNotFoundError('PricingRule', `${input.priceListId}:${input.skuId}`);
  const snap = snapshotRule(rule, { id: deps.idGenerator.generate(), now: deps.clock.now(), rateObservationId: input.rateObservationId ?? null });
  return deps.snapshots.create(snap);
}
