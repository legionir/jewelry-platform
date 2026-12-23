/**
 * Compliance — پیاده‌سازی Postgres مخزن موجودی گزارش (BE-CMP-03).
 *
 * گزارش موجودی (`GET /api/v1/compliance/reports/inventory`) باید در production
 * از داده واقعی بخواند، نه از مخزن حافظه‌ای. منبع داده:
 * - `lots` با `source_type = 'sku'` (لات‌های متصل به کالا؛ حساب فلزی SKU ندارد)
 * - `stock_movements` برای وزن فیزیکی فعلی هر لات (لات + حرکت‌های in − out)
 * - `rate_observations` برای نرخ snapshot: آخرین نرخ approved طلا، اول سطح سازمان،
 *   در نبود آن سطح پلتفرم (`organization_id IS NULL`)؛ در نبود هر دو نرخ صفر.
 *
 * همه محاسبات وزن با BigInt و مقیاس 6 رقم اعشار (NUMERIC(20,6)) انجام می‌شود تا
 * خطای شناور رخ ندهد؛ قالب خروجی وزن «integer.ffffff» با حداقل 4 رقم اعشار است.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { ReportInventoryRepository } from '../application/reports.js';

type Db = Kysely<Database>;

const WEIGHT_SCALE = 1_000_000n;

/** رشته وزن (حداکثر 6 اعشار) را به BigInt مقیاس 6 تبدیل می‌کند. */
export function weightToMicros(value: string): bigint {
  const trimmed = value.trim();
  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const frac = (fracPart + '000000').slice(0, 6);
  const units = BigInt(intPart === '' ? '0' : intPart) * WEIGHT_SCALE + BigInt(frac);
  return negative ? -units : units;
}

/** BigInt مقیاس 6 را به رشته وزن با 4 رقم اعشار (بدون برش مقدار) برمی‌گرداند. */
export function microsToWeight(units: bigint): string {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const whole = abs / WEIGHT_SCALE;
  const rem = abs % WEIGHT_SCALE;
  const frac = rem.toString().padStart(6, '0').slice(0, 4);
  return (negative ? '-' : '') + whole.toString() + '.' + frac;
}

export class KyselyReportInventoryRepository implements ReportInventoryRepository {
  constructor(private readonly db: Db) {}

  async listByOrganization(
    organizationId: string,
  ): Promise<{ skuId: string; weightG: string; rateSnapshot: string }[]> {
    return withEffectiveTenant(this.db, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const lots = await db
        .selectFrom('lots')
        .select(['id', 'source_id', 'weight_g'])
        .where('organization_id', '=', organizationId)
        .where('source_type', '=', 'sku')
        .execute();

      if (lots.length === 0) {
        return [];
      }

      const movements = await db
        .selectFrom('stock_movements')
        .select(['lot_id', 'direction', 'weight_g'])
        .where('organization_id', '=', organizationId)
        .execute();

      const delta = new Map<string, bigint>();
      for (const movement of movements) {
        const weight = weightToMicros(String(movement.weight_g));
        const signed = movement.direction === 'out' ? -weight : weight;
        delta.set(String(movement.lot_id), (delta.get(String(movement.lot_id)) ?? 0n) + signed);
      }

      const rate = await this.latestGoldRate(db, organizationId);

      const bySku = new Map<string, bigint>();
      for (const lot of lots) {
        const current = weightToMicros(String(lot.weight_g)) + (delta.get(String(lot.id)) ?? 0n);
        if (current <= 0n) continue;
        const skuId = String(lot.source_id);
        bySku.set(skuId, (bySku.get(skuId) ?? 0n) + current);
      }

      return [...bySku.entries()].map(([skuId, weight]) => ({
        skuId,
        weightG: microsToWeight(weight),
        rateSnapshot: rate,
      }));
    });
  }

  /** آخرین نرخ هر گرم طلای approved: اول سازمان، سپس سطح پلتفرم؛ پیش‌فرض «0.000000». */
  private async latestGoldRate(db: Db, organizationId: string): Promise<string> {
    const orgRate = await db
      .selectFrom('rate_observations')
      .select(['price_per_gram_rial'])
      .where('organization_id', '=', organizationId)
      .where('metal_code', '=', 'gold')
      .where('status', '=', 'approved')
      .orderBy('valid_from', 'desc')
      .limit(1)
      .executeTakeFirst();
    if (orgRate !== undefined) {
      return String(orgRate.price_per_gram_rial);
    }
    const platformRate = await db
      .selectFrom('rate_observations')
      .select(['price_per_gram_rial'])
      .where('organization_id', 'is', null)
      .where('metal_code', '=', 'gold')
      .where('status', '=', 'approved')
      .orderBy('valid_from', 'desc')
      .limit(1)
      .executeTakeFirst();
    return platformRate === undefined ? '0.000000' : String(platformRate.price_per_gram_rial);
  }
}
