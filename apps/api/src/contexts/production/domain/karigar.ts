/**
 * Production context — پروفایل استادکار/پیمانکار و نرخ اجرت.
 *
 * هر پروفایل در scope یک سازمان است. مهارت‌ها (skills) از نوع عملیات routing
 * می‌آیند؛ نرخ اجرت به‌صورت پنجرهٔ اعتبار (effectiveFrom/validTo) ثبت می‌شود
 * تا نرخ در لحظهٔ پذیرش کار قابل snapshot باشد.
 */

import { InvalidKarigarError } from './errors.js';
import { isOperationType, type OperationType } from './routing.js';
import { formatDecimal, parseDecimal } from './decimal.js';

/** نوع شخص اجراکنندهٔ عملیات تولید. */
export type KarigarType = 'karigar' | 'contractor';

const KARIGAR_TYPES: readonly KarigarType[] = ['karigar', 'contractor'];

/** مبنای نرخ اجرت. */
export type RateUnit = 'g' | 'piece' | 'hour';

const RATE_UNITS: readonly RateUnit[] = ['g', 'piece', 'hour'];

/** یک نرخ اجرت ثبت‌شده برای یک عملیات. */
export interface KarigarRate {
  readonly operationType: OperationType;
  readonly amount: string;
  readonly unit: RateUnit;
  readonly effectiveFrom: Date;
  readonly validTo: Date | null;
}

/** پروفایل استادکار/پیمانکار. */
export interface KarigarProfile {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly type: KarigarType;
  readonly phone: string | null;
  readonly skills: readonly OperationType[];
  readonly rates: readonly KarigarRate[];
  readonly active: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** ورودی ساخت پروفایل. */
export interface CreateKarigarInput {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly type: KarigarType;
  readonly phone?: string | null;
  readonly skills?: readonly OperationType[];
  readonly createdAt: Date;
}

/** ورودی ثبت نرخ اجرت. */
export interface SetKarigarRateInput {
  readonly operationType: OperationType;
  readonly amount: string;
  readonly unit: RateUnit;
  readonly effectiveFrom: Date;
  readonly validTo?: Date | null;
}

function assertStringField(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidKarigarError(`فیلد «${field}» پروفایل استادکار/پیمانکار الزامی است.`);
  }
  return value.trim();
}

function assertValidDate(value: Date, field: string): void {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new InvalidKarigarError(`تاریخ «${field}» نامعتبر است.`);
  }
}

/** آیا رشتهٔ داده‌شده یک نوع پروفایل مجاز است؟ */
export function isKarigarType(value: string): value is KarigarType {
  return (KARIGAR_TYPES as readonly string[]).includes(value);
}

/** آیا واحد نرخ مجاز است؟ */
export function isRateUnit(value: string): value is RateUnit {
  return (RATE_UNITS as readonly string[]).includes(value);
}

/** ساخت پروفایل با اعتبارسنجی کامل. */
export function createKarigar(input: CreateKarigarInput): KarigarProfile {
  const code = assertStringField(input.code, 'code');
  const name = assertStringField(input.name, 'name');
  if (!isKarigarType(input.type)) {
    throw new InvalidKarigarError(
      `نوع پروفایل «${String(input.type)}» مجاز نیست (karigar یا contractor).`,
    );
  }
  if (input.phone !== undefined && input.phone !== null && input.phone.trim().length === 0) {
    throw new InvalidKarigarError('شماره تماس خالی معتبر نیست.');
  }
  const skills = input.skills ?? [];
  for (const skill of skills) {
    if (!isOperationType(skill)) {
      throw new InvalidKarigarError(`مهارت «${skill}» یک نوع عملیات مجاز نیست.`);
    }
  }
  const uniqueSkills = [...new Set(skills)];
  assertValidDate(input.createdAt, 'createdAt');

  return {
    id: input.id,
    organizationId: input.organizationId,
    code,
    name,
    type: input.type,
    phone: input.phone ?? null,
    skills: uniqueSkills,
    rates: [],
    active: true,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
  };
}

/** آیا استادکار مهارت انجام این عملیات را دارد؟ */
export function hasSkill(profile: KarigarProfile, operationType: OperationType): boolean {
  return profile.skills.includes(operationType);
}

/** ثبت/به‌روزرسانی نرخ اجرت برای یک عملیات (پنجرهٔ اعتبار). */
export function setKarigarRate(profile: KarigarProfile, input: SetKarigarRateInput): KarigarProfile {
  if (!isOperationType(input.operationType)) {
    throw new InvalidKarigarError(`نوع عملیات «${input.operationType}» برای نرخ مجاز نیست.`);
  }
  if (!isRateUnit(input.unit)) {
    throw new InvalidKarigarError(`واحد نرخ «${String(input.unit)}» مجاز نیست.`);
  }
  parseDecimal(input.amount, 'amount');
  assertValidDate(input.effectiveFrom, 'effectiveFrom');
  if (input.validTo !== undefined && input.validTo !== null) {
    assertValidDate(input.validTo, 'validTo');
    if (input.validTo.getTime() <= input.effectiveFrom.getTime()) {
      throw new InvalidKarigarError('تاریخ پایان اعتبار باید پس از تاریخ آغاز باشد.');
    }
  }

  const rate: KarigarRate = {
    operationType: input.operationType,
    amount: formatDecimal(parseDecimal(input.amount, 'amount')),
    unit: input.unit,
    effectiveFrom: input.effectiveFrom,
    validTo: input.validTo ?? null,
  };

  const remaining = profile.rates.filter((existing) => existing.operationType !== rate.operationType);
  const rates = [...remaining, rate].sort(
    (a, b) => a.effectiveFrom.getTime() - b.effectiveFrom.getTime(),
  );

  return {
    ...profile,
    rates,
    updatedAt: new Date(),
  };
}

/** غیرفعال/فعال کردن پروفایل. */
export function setKarigarActive(profile: KarigarProfile, active: boolean): KarigarProfile {
  return {
    ...profile,
    active,
    updatedAt: new Date(),
  };
}
