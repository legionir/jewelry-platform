/** Cost snapshot for a production order. Rates are captured at posting time. */
import { DECIMAL_SCALE, assertPositiveDecimal, parseDecimal } from './decimal.js';
import { ProductionError } from './errors.js';

export type CostingMethod = 'weighted_average' | 'specific_identification';
export type CostCategory = 'metal' | 'labor' | 'stone' | 'overhead' | 'external';

export interface CostingInputLine {
  readonly category: CostCategory;
  readonly description: string;
  readonly quantity: string;
  readonly unit: string;
  readonly unitRateRial: string;
  readonly rateSource: string;
  readonly rateCapturedAt: Date;
  readonly lotId?: string | null | undefined;
}

export interface CostingLine extends CostingInputLine {
  readonly amountRial: string;
  readonly lotId: string | null;
}

export interface ProductionCostSnapshot {
  readonly id: string;
  readonly organizationId: string;
  readonly productionOrderId: string;
  readonly method: CostingMethod;
  readonly lines: readonly CostingLine[];
  readonly totalsRial: Readonly<Record<CostCategory, string>>;
  readonly totalRial: string;
  readonly actorId: string;
  readonly createdAt: Date;
}

const CATEGORIES: readonly CostCategory[] = ['metal', 'labor', 'stone', 'overhead', 'external'];
const integerRial = /^(?:0|[1-9]\d*)$/;

/** Create an immutable cost snapshot using integer-rial arithmetic only. */
export function createProductionCostSnapshot(input: {
  id: string;
  organizationId: string;
  productionOrderId: string;
  method: CostingMethod;
  lines: readonly CostingInputLine[];
  actorId: string;
  createdAt: Date;
}): ProductionCostSnapshot {
  for (const [field, value] of Object.entries({
    id: input.id, organizationId: input.organizationId,
    productionOrderId: input.productionOrderId, actorId: input.actorId,
  })) {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new ProductionError('INVALID_COSTING', `فیلد ${field} الزامی است.`, 422);
    }
  }
  if (!['weighted_average', 'specific_identification'].includes(input.method)) {
    throw new ProductionError('INVALID_COSTING_METHOD', 'روش هزینه‌یابی نامعتبر است.', 422);
  }
  if (!(input.createdAt instanceof Date) || Number.isNaN(input.createdAt.getTime())) {
    throw new ProductionError('INVALID_COSTING', 'زمان ثبت بهای تمام‌شده نامعتبر است.', 422);
  }
  if (input.lines.length === 0 || input.lines.length > 200) {
    throw new ProductionError('INVALID_COSTING', 'بهای تمام‌شده باید ۱ تا ۲۰۰ ردیف داشته باشد.', 422);
  }

  const totals: Record<CostCategory, bigint> = {
    metal: 0n, labor: 0n, stone: 0n, overhead: 0n, external: 0n,
  };
  const lines = input.lines.map((line) => {
    if (!CATEGORIES.includes(line.category)) {
      throw new ProductionError('INVALID_COST_CATEGORY', 'دستهٔ هزینه نامعتبر است.', 422);
    }
    const description = line.description.trim();
    const unit = line.unit.trim();
    const rateSource = line.rateSource.trim();
    if (!description || description.length > 200 || !unit || unit.length > 20 || !rateSource || rateSource.length > 120) {
      throw new ProductionError('INVALID_COSTING', 'شرح، واحد و منبع نرخ الزامی و محدود هستند.', 422);
    }
    const quantity = assertPositiveDecimal(line.quantity, 'quantity');
    if (!integerRial.test(line.unitRateRial) || BigInt(line.unitRateRial) <= 0n) {
      throw new ProductionError('INVALID_COST_RATE', 'نرخ واحد باید عدد صحیح ریالِ مثبت باشد.', 422);
    }
    if (!(line.rateCapturedAt instanceof Date) || Number.isNaN(line.rateCapturedAt.getTime())) {
      throw new ProductionError('INVALID_COST_RATE_SNAPSHOT', 'زمان snapshot نرخ نامعتبر است.', 422);
    }
    const lotId = line.lotId?.trim() || null;
    if (input.method === 'specific_identification' && (line.category === 'metal' || line.category === 'stone') && !lotId) {
      throw new ProductionError('COSTING_LOT_REQUIRED', 'در روش شناسایی ویژه، ردیف فلز/سنگ باید شناسهٔ lot داشته باشد.', 422);
    }
    const scaledQuantity = parseDecimal(quantity, 'quantity');
    const unitRate = BigInt(line.unitRateRial);
    const amount = (scaledQuantity * unitRate + DECIMAL_SCALE / 2n) / DECIMAL_SCALE;
    if (amount <= 0n) {
      throw new ProductionError('INVALID_COST_AMOUNT', 'مبلغ محاسبه‌شدهٔ ردیف باید مثبت باشد.', 422);
    }
    totals[line.category] += amount;
    return {
      category: line.category, description, quantity, unit, unitRateRial: unitRate.toString(),
      rateSource, rateCapturedAt: line.rateCapturedAt, lotId, amountRial: amount.toString(),
    };
  });
  const total = Object.values(totals).reduce((sum, amount) => sum + amount, 0n);
  return {
    id: input.id, organizationId: input.organizationId.trim(),
    productionOrderId: input.productionOrderId.trim(), method: input.method, lines,
    totalsRial: Object.fromEntries(CATEGORIES.map((category) => [category, totals[category].toString()])) as Record<CostCategory, string>,
    totalRial: total.toString(), actorId: input.actorId.trim(), createdAt: input.createdAt,
  };
}
