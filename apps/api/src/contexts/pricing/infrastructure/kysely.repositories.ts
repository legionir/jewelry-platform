/**
 * Pricing context — پیاده‌سازی Kysely روی جداول price_lists / pricing_rules /
 * price_snapshots / rate_observations. همه جداول tenant-scoped هستند و از
 * طریق withEffectiveTenant (RLS) با سازمان صریح یا سازمان درخواست اجرا می‌شوند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { PriceList, PricingRule, PriceSnapshot } from '../domain/pricing.js';
import type { RateObservation, RateObservationStatus } from '../domain/rate-observation.js';
import type { PriceListRepository, RuleRepository, SnapshotRepository } from '../application/ports.js';
import type { RateObservationRepository } from '../application/observations.js';

interface Row { [k: string]: unknown }

const str = (v: unknown): string => String(v);
const date = (v: unknown): Date => new Date(String(v));
const optDate = (v: unknown): Date | null => (v === null || v === undefined ? null : new Date(String(v)));

function toPriceList(r: Row): PriceList {
  return {
    id: str(r.id), organizationId: str(r.organization_id), code: str(r.code), name: str(r.name),
    customerOrganizationId: r.customer_organization_id ? str(r.customer_organization_id) : null,
    isActive: Boolean(r.is_active), version: Number(r.version), createdAt: date(r.created_at),
  };
}

function toRule(r: Row): PricingRule {
  return {
    id: str(r.id), organizationId: str(r.organization_id), priceListId: str(r.price_list_id),
    skuId: str(r.sku_id), unitPriceRial: str(r.unit_price_rial), effectiveFrom: date(r.effective_from),
    effectiveTo: optDate(r.effective_to), ruleVersion: Number(r.rule_version), createdAt: date(r.created_at),
  };
}

function toObservation(r: Row): RateObservation {
  return {
    id: str(r.id), organizationId: r.organization_id ? str(r.organization_id) : null,
    metalCode: str(r.metal_code), finenessBasis: Number(r.fineness_basis),
    pricePerGramRial: str(r.price_per_gram_rial), sourceCode: str(r.source_code),
    observedAt: date(r.observed_at), validFrom: date(r.valid_from), validUntil: optDate(r.valid_until),
    approvedBy: r.approved_by ? str(r.approved_by) : null, status: str(r.status) as RateObservationStatus,
  };
}

type Db = Kysely<Database>;

export class KyselyPriceListRepository implements PriceListRepository {
  constructor(private readonly d: Db) {}
  async create(l: PriceList): Promise<PriceList> {
    await withEffectiveTenant(this.d, l.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('price_lists').values({
        id: l.id, organization_id: l.organizationId, code: l.code, name: l.name,
        customer_organization_id: l.customerOrganizationId, is_active: l.isActive,
        version: l.version, created_at: l.createdAt,
      } as never).execute();
    });
    return l;
  }
  async findById(org: string, id: string): Promise<PriceList | null> {
    const row = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('price_lists').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row === undefined ? null : toPriceList(row as Row);
  }
  async findByCode(org: string, code: string): Promise<PriceList | null> {
    const row = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('price_lists').selectAll().where('code', '=', code).executeTakeFirst(),
    );
    return row === undefined ? null : toPriceList(row as Row);
  }
  async list(org: string): Promise<PriceList[]> {
    const rows = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('price_lists').selectAll().orderBy('created_at', 'asc').execute(),
    );
    return rows.map((r) => toPriceList(r as Row));
  }
}

export class KyselyRuleRepository implements RuleRepository {
  constructor(private readonly d: Db) {}
  async create(r: PricingRule): Promise<PricingRule> {
    await withEffectiveTenant(this.d, r.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('pricing_rules').values({
        id: r.id, organization_id: r.organizationId, price_list_id: r.priceListId, sku_id: r.skuId,
        unit_price_rial: r.unitPriceRial, effective_from: r.effectiveFrom,
        effective_to: r.effectiveTo, rule_version: r.ruleVersion, created_at: r.createdAt,
      } as never).execute();
    });
    return r;
  }
  async listByList(org: string, priceListId: string): Promise<PricingRule[]> {
    const rows = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('pricing_rules').selectAll()
        .where('price_list_id', '=', priceListId).orderBy('rule_version', 'asc').execute(),
    );
    return rows.map((r) => toRule(r as Row));
  }
  async activeAt(org: string, priceListId: string, skuId: string, at: Date): Promise<PricingRule | null> {
    const row = await withEffectiveTenant(this.d, org, async (trx) =>
      (trx as unknown as Db).selectFrom('pricing_rules').selectAll()
        .where('price_list_id', '=', priceListId).where('sku_id', '=', skuId)
        .where('effective_from', '<=', at)
        .where((eb) => eb.or([eb('effective_to', 'is', null), eb('effective_to', '>', at)]))
        .orderBy('rule_version', 'desc').executeTakeFirst(),
    );
    return row === undefined ? null : toRule(row as Row);
  }
}

export class KyselySnapshotRepository implements SnapshotRepository {
  constructor(private readonly d: Db) {}
  async create(s: PriceSnapshot): Promise<PriceSnapshot> {
    await withEffectiveTenant(this.d, s.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('price_snapshots').values({
        id: s.id, organization_id: s.organizationId, price_list_id: s.priceListId, rule_id: s.ruleId,
        rule_version: s.ruleVersion, sku_id: s.skuId, unit_price_rial: s.unitPriceRial,
        snapshot_at: s.snapshotAt, rate_observation_id: s.rateObservationId,
      } as never).execute();
    });
    return s;
  }
}

export class KyselyRateObservationRepository implements RateObservationRepository {
  constructor(private readonly d: Db) {}
  async create(o: RateObservation): Promise<RateObservation> {
    await withEffectiveTenant(this.d, o.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('rate_observations').values({
        id: o.id, organization_id: o.organizationId, metal_code: o.metalCode,
        fineness_basis: o.finenessBasis, price_per_gram_rial: o.pricePerGramRial,
        source_code: o.sourceCode, observed_at: o.observedAt, valid_from: o.validFrom,
        valid_until: o.validUntil, approved_by: o.approvedBy, status: o.status,
      } as never).execute();
    });
    return o;
  }
  async findById(id: string): Promise<RateObservation | null> {
    const row = await withEffectiveTenant(this.d, null, async (trx) =>
      (trx as unknown as Db).selectFrom('rate_observations').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row === undefined ? null : toObservation(row as Row);
  }
  async listValidAt(organizationId: string | null, metalCode: string, at: Date): Promise<RateObservation[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('rate_observations').selectAll()
        .where('organization_id', 'is', organizationId)
        .where('metal_code', '=', metalCode).where('status', '=', 'approved')
        .where('valid_from', '<=', at)
        .where((eb) => eb.or([eb('valid_until', 'is', null), eb('valid_until', '>=', at)]))
        .orderBy('valid_from', 'desc').execute(),
    );
    return rows.map((r) => toObservation(r as Row));
  }
  async update(o: RateObservation): Promise<RateObservation> {
    await withEffectiveTenant(this.d, o.organizationId, async (trx) => {
      await (trx as unknown as Db).updateTable('rate_observations').set({
        status: o.status, approved_by: o.approvedBy, valid_from: o.validFrom,
        valid_until: o.validUntil, price_per_gram_rial: o.pricePerGramRial,
      } as never).where('id', '=', o.id).execute();
    });
    return o;
  }
}
