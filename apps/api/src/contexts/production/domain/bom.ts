/**
 * Production context — نسخهٔ BOM (Bill of Materials).
 *
 * BOM نسخه‌دار و immutable است: برای هر تغییر، نسخهٔ جدید ساخته می‌شود و
 * نسخهٔ قبلی دست‌نخورده می‌ماند. هر نسخه بازهٔ اعتبار (validFrom/validTo)
 * دارد و در یک لحظه فقط یک نسخهٔ معتبر برای هر محصول وجود دارد.
 */

import { InvalidBomError } from './errors.js';
import {
  assertNonNegativeDecimal,
  assertPositiveDecimal,
  assertRateInUnitInterval,
} from './decimal.js';

/** واحد اندازه‌گیری کامپوننت BOM. */
export type BomUnit = 'g' | 'mg' | 'carat' | 'piece' | 'mm';

const BOM_UNITS: readonly BomUnit[] = ['g', 'mg', 'carat', 'piece', 'mm'];

/** یک خط کامپوننت در BOM. */
export interface BomComponent {
  /** شناسهٔ کامپوننت (SKU، سنگ، فلز یا مادهٔ کمکی). */
  readonly componentId: string;
  /** مقدار مصرف به ازای یک واحد محصول. */
  readonly quantity: string;
  readonly unit: BomUnit;
  /** نرخ ضایعات مجاز در بازهٔ [0, 1). */
  readonly scrapRate: string;
}

/** نسخهٔ BOM. */
export interface Bom {
  readonly id: string;
  readonly organizationId: string;
  readonly productId: string;
  readonly version: number;
  readonly components: readonly BomComponent[];
  readonly validFrom: Date;
  readonly validTo: Date | null;
  readonly createdAt: Date;
  readonly createdBy: string;
}

/** ورودی ساخت نسخهٔ BOM. */
export interface CreateBomInput {
  readonly id: string;
  readonly organizationId: string;
  readonly productId: string;
  readonly version: number;
  readonly components: readonly BomComponent[];
  readonly validFrom: Date;
  readonly validTo?: Date | null;
  readonly createdAt: Date;
  readonly createdBy: string;
}

/** اعتبارسنجی یک کامپوننت BOM و بازگرداندن شکل نرمال‌شده. */
export function normalizeBomComponent(component: BomComponent): BomComponent {
  if (typeof component.componentId !== 'string' || component.componentId.trim().length === 0) {
    throw new InvalidBomError('شناسهٔ کامپوننت BOM الزامی است.');
  }
  if (!BOM_UNITS.includes(component.unit)) {
    throw new InvalidBomError(`واحد کامپوننت BOM نامعتبر است: ${component.unit}`);
  }
  return {
    componentId: component.componentId.trim(),
    quantity: assertPositiveDecimal(component.quantity, 'component.quantity'),
    unit: component.unit,
    scrapRate: assertRateInUnitInterval(component.scrapRate, 'component.scrapRate'),
  };
}

/** ساخت نسخهٔ BOM با اعتبارسنجی کامل. */
export function createBom(input: CreateBomInput): Bom {
  if (typeof input.productId !== 'string' || input.productId.trim().length === 0) {
    throw new InvalidBomError('شناسهٔ محصول BOM الزامی است.');
  }
  if (!Number.isInteger(input.version) || input.version < 1) {
    throw new InvalidBomError(`شمارهٔ نسخهٔ BOM نامعتبر است: ${input.version}`);
  }
  if (!Array.isArray(input.components) || input.components.length === 0) {
    throw new InvalidBomError('BOM باید حداقل یک کامپوننت داشته باشد.');
  }
  if (Number.isNaN(input.validFrom.getTime())) {
    throw new InvalidBomError('تاریخ شروع اعتبار BOM نامعتبر است.');
  }
  if (input.validTo !== undefined && input.validTo !== null) {
    if (Number.isNaN(input.validTo.getTime())) {
      throw new InvalidBomError('تاریخ پایان اعتبار BOM نامعتبر است.');
    }
    if (input.validTo.getTime() <= input.validFrom.getTime()) {
      throw new InvalidBomError('تاریخ پایان اعتبار BOM باید بعد از تاریخ شروع باشد.');
    }
  }
  if (typeof input.createdBy !== 'string' || input.createdBy.trim().length === 0) {
    throw new InvalidBomError('سازندهٔ نسخهٔ BOM الزامی است.');
  }

  const components = input.components.map(normalizeBomComponent);
  const seen = new Set<string>();
  for (const component of components) {
    if (seen.has(component.componentId)) {
      throw new InvalidBomError(`کامپوننت تکراری در BOM: ${component.componentId}`);
    }
    seen.add(component.componentId);
  }

  return {
    id: input.id,
    organizationId: input.organizationId,
    productId: input.productId.trim(),
    version: input.version,
    components,
    validFrom: input.validFrom,
    validTo: input.validTo ?? null,
    createdAt: input.createdAt,
    createdBy: input.createdBy,
  };
}

/** آیا نسخهٔ BOM در لحظهٔ مشخص معتبر است؟ */
export function isBomEffectiveAt(bom: Bom, at: Date): boolean {
  if (at.getTime() < bom.validFrom.getTime()) {
    return false;
  }
  if (bom.validTo !== null && at.getTime() >= bom.validTo.getTime()) {
    return false;
  }
  return true;
}

/**
 * ساخت نسخهٔ بعدی BOM از روی نسخهٔ قبلی.
 *
 * نسخهٔ قبلی تغییر نمی‌کند؛ فقط یک نسخهٔ جدید با شمارهٔ بعدی و بازهٔ اعتبار
 * جدید ساخته می‌شود. نسخهٔ قبلی به‌طور خودکار در لحظهٔ validFrom نسخهٔ جدید
 * بسته می‌شود (validTo = validFrom نسخهٔ جدید).
 */
export function createNextBomVersion(
  previous: Bom,
  input: {
    readonly id: string;
    readonly components: readonly BomComponent[];
    readonly validFrom: Date;
    readonly createdAt: Date;
    readonly createdBy: string;
  },
): { readonly previous: Bom; readonly next: Bom } {
  if (input.validFrom.getTime() <= previous.validFrom.getTime()) {
    throw new InvalidBomError(
      'بازهٔ اعتبار نسخهٔ جدید BOM باید بعد از نسخهٔ قبلی شروع شود.',
    );
  }
  const next = createBom({
    id: input.id,
    organizationId: previous.organizationId,
    productId: previous.productId,
    version: previous.version + 1,
    components: input.components,
    validFrom: input.validFrom,
    validTo: previous.validTo,
    createdAt: input.createdAt,
    createdBy: input.createdBy,
  });
  const closedPrevious: Bom = { ...previous, validTo: input.validFrom };
  return { previous: closedPrevious, next };
}

/** مجموع مقدار مصرف یک کامپوننت با احتساب ضایعات (برای یک واحد محصول). */
export function componentQuantityWithScrap(component: BomComponent): string {
  const quantity = assertNonNegativeDecimal(component.quantity, 'component.quantity');
  const scrapRate = assertRateInUnitInterval(component.scrapRate, 'component.scrapRate');
  const [wholeQ, fractionQ = ''] = quantity.split('.');
  const [wholeS, fractionS = ''] = scrapRate.split('.');
  const quantityScaled = BigInt(wholeQ ?? '0') * 1_000_000n + BigInt(`${fractionQ}000000`.slice(0, 6));
  const scrapScaled = BigInt(wholeS ?? '0') * 1_000_000n + BigInt(`${fractionS}000000`.slice(0, 6));
  const total = quantityScaled + (quantityScaled * scrapScaled) / 1_000_000n;
  const whole = total / 1_000_000n;
  const fraction = (total % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '');
  return fraction.length === 0 ? `${whole}` : `${whole}.${fraction}`;
}
