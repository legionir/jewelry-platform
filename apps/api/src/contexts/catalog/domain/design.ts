/**
 * Catalog context — entity «طرح» (Design).
 *
 * طرح مشخصات فنی یک مدل محصول است (مثلاً «انگشتر طرح ۱۲۳») و به یک خانواده
 * تعلق دارد. وزن و عیار پیش‌فرض طرح، مقادیر مرجع قیمت‌گذاری و تولید هستند.
 *
 * قواعد غیرقابل مذاکره Master Prompt:
 * - وزن همیشه NUMERIC(20,6) و به‌صورت string (هرگز float).
 * - عیار بر مبنای 1000 (طلای ۱۸ عیار = 750، طلای ۲۱ عیار = 875).
 */

import { InvalidFinenessError, InvalidWeightError } from './errors.js';
import { InvalidFamilyCodeError, InvalidFamilyNameError } from './family.js';

/** عیارهای متداول طلای ایران بر مبنای 1000. */
export const FINENESS_18K = 750;
export const FINENESS_21K = 875;
/** بازه مجاز عیار (بر مبنای 1000). */
export const FINENESS_MIN = 1;
export const FINENESS_MAX = 1000;

/** قواعد اعتبارسنجی کد و نام طرح. */
export const DESIGN_CODE_MAX_LENGTH = 64;
export const DESIGN_NAME_MIN_LENGTH = 2;
export const DESIGN_NAME_MAX_LENGTH = 200;
export const DESIGN_CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** قالب وزن NUMERIC(20,6): حداکثر 14 رقم صحیح و 6 رقم اعشار. */
export const WEIGHT_PATTERN = /^\d{1,14}(?:\.\d{1,6})?$/;

/** خطای کد طرح نامعتبر. */
export class InvalidDesignCodeError extends InvalidFamilyCodeError {
  constructor(code: string) {
    super(code);
    this.name = 'InvalidDesignCodeError';
  }
}

/** خطای نام طرح نامعتبر. */
export class InvalidDesignNameError extends InvalidFamilyNameError {
  constructor() {
    super();
    this.name = 'InvalidDesignNameError';
  }
}

/** entity طرح. */
export interface Design {
  readonly id: string;
  readonly organizationId: string;
  readonly familyId: string;
  readonly code: string;
  readonly name: string;
  readonly description: string;
  /** عیار پیش‌فرض طرح بر مبنای 1000 (مثلاً 750 برای طلای ۱۸). */
  readonly defaultFineness: number;
  /** وزن پیش‌فرض طرح به گرم؛ NUMERIC(20,6) به‌صورت string (هرگز float). */
  readonly defaultWeightG: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت طرح جدید. */
export interface CreateDesignInput {
  id: string;
  organizationId: string;
  familyId: string;
  code: string;
  name: string;
  description?: string;
  /** عیار پیش‌فرض بر مبنای 1000؛ پیش‌فرض 750 (طلای ۱۸). */
  defaultFineness?: number;
  /** وزن پیش‌فرض به گرم؛ NUMERIC(20,6) به‌صورت string. */
  defaultWeightG?: string;
  isActive?: boolean;
  createdAt?: Date;
}

/** نرمال‌سازی وزن به قالب NUMERIC(20,6) (حذف صفرهای بی‌معنی انتهای اعشار). */
export function normalizeWeightG(weightG: string): string {
  const trimmed = weightG.trim();
  if (!WEIGHT_PATTERN.test(trimmed)) {
    return trimmed;
  }
  const [integerPart, decimalPart = ''] = trimmed.split('.');
  const normalizedDecimal = decimalPart.replace(/0+$/, '');
  return normalizedDecimal.length > 0 ? `${integerPart}.${normalizedDecimal}` : integerPart;
}

/** اعتبارسنجی وزن: باید عدد نامنفی در قالب NUMERIC(20,6) باشد. */
export function assertValidWeightG(weightG: string): void {
  const trimmed = weightG.trim();
  if (!WEIGHT_PATTERN.test(trimmed)) {
    throw new InvalidWeightError(weightG);
  }
  if (Number(trimmed) < 0) {
    throw new InvalidWeightError(weightG);
  }
}

/** اعتبارسنجی عیار: باید عدد صحیح بین 1 و 1000 باشد. */
export function assertValidFineness(fineness: number): void {
  if (!Number.isInteger(fineness) || fineness < FINENESS_MIN || fineness > FINENESS_MAX) {
    throw new InvalidFinenessError(fineness);
  }
}

/** ساخت طرح با اعتبارسنجی کد، نام، وزن و عیار. */
export function createDesign(input: CreateDesignInput): Design {
  const code = input.code.trim().toLowerCase();
  if (code.length === 0 || code.length > DESIGN_CODE_MAX_LENGTH || !DESIGN_CODE_PATTERN.test(code)) {
    throw new InvalidDesignCodeError(input.code);
  }
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name.length < DESIGN_NAME_MIN_LENGTH || name.length > DESIGN_NAME_MAX_LENGTH) {
    throw new InvalidDesignNameError();
  }

  const weightG = normalizeWeightG(input.defaultWeightG ?? '0');
  assertValidWeightG(weightG);

  const fineness = input.defaultFineness ?? FINENESS_18K;
  assertValidFineness(fineness);

  return {
    id: input.id,
    organizationId: input.organizationId,
    familyId: input.familyId,
    code,
    name,
    description: input.description?.trim() ?? '',
    defaultFineness: fineness,
    defaultWeightG: weightG,
    isActive: input.isActive ?? true,
    createdAt: input.createdAt ?? new Date(),
  };
}
