/**
 * Parties context — موجودیت «طرف حساب» (Party).
 *
 * طرف حساب هر شخص یا سازمانی است که با سازمان جاری رابطه تجاری دارد:
 * مشتری، تأمین‌کننده، کارگر (karigar)، پیمان‌کار یا سایر.
 */

import { InvalidPartyTypeError } from './errors.js';

/** انواع طرف حساب. */
export const PARTY_TYPES = [
  'customer',
  'supplier',
  'karigar',
  'contractor',
  'other',
] as const;

export type PartyType = (typeof PARTY_TYPES)[number];

/** موجودیت طرف حساب. */
export interface Party {
  readonly id: string;
  readonly organizationId: string;
  readonly type: PartyType;
  name: string;
  phone: string | null;
  email: string | null;
  /** کد ملی (اشخاص حقیقی) یا شناسه ملی/ثبتی (اشخاص حقوقی). */
  nationalId: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  readonly createdAt: Date;
  updatedAt: Date;
}

/** ورودی ساخت طرف حساب. */
export interface CreatePartyInput {
  id: string;
  organizationId: string;
  type: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  nationalId?: string | null;
  address?: string | null;
  notes?: string | null;
  createdAt: Date;
}

/** بررسی معتبر بودن نوع طرف حساب. */
export function isPartyType(value: string): value is PartyType {
  return (PARTY_TYPES as readonly string[]).includes(value);
}

/**
 * اعتبارسنجی کد ملی ایران (۱۰ رقم با رقم کنترل) یا شناسه ملی/ثبتی.
 * اگر مقدار خالی باشد، اختیاری است و null برگردانده می‌شود.
 */
export function validateNationalId(nationalId: string | null | undefined): string | null {
  if (nationalId === undefined || nationalId === null) return null;
  const trimmed = nationalId.trim();
  if (trimmed.length === 0) return null;
  if (!/^\d{10}$/.test(trimmed)) {
    throw new InvalidPartyTypeError(`کد ملی/شناسه نامعتبر است: ${trimmed}`);
  }
  // رقم کنترل کد ملی ایران.
  const digits = trimmed.split('').map(Number);
  const check = digits[9];
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += digits[i] * (10 - i);
  }
  const remainder = sum % 11;
  const expected = remainder < 2 ? remainder : 11 - remainder;
  if (check !== expected) {
    throw new InvalidPartyTypeError(`رقم کنترل کد ملی نامعتبر است: ${trimmed}`);
  }
  return trimmed;
}

/** ساخت طرف حساب با اعتبارسنجی. */
export function createParty(input: CreatePartyInput): Party {
  if (!isPartyType(input.type)) {
    throw new InvalidPartyTypeError(input.type);
  }
  const name = input.name.trim();
  if (name.length < 2 || name.length > 200) {
    throw new InvalidPartyTypeError(`نام طرف حساب باید بین ۲ تا ۲۰۰ کاراکتر باشد: ${input.name}`);
  }
  const nationalId = validateNationalId(input.nationalId);
  const now = input.createdAt;
  return {
    id: input.id,
    organizationId: input.organizationId,
    type: input.type,
    name,
    phone: input.phone?.trim() || null,
    email: input.email?.trim() || null,
    nationalId,
    address: input.address?.trim() || null,
    notes: input.notes?.trim() || null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
}

/** غیرفعال‌سازی طرف حساب. */
export function deactivateParty(party: Party, now: Date): Party {
  return { ...party, isActive: false, updatedAt: now };
}

/** فعال‌سازی طرف حساب. */
export function activateParty(party: Party, now: Date): Party {
  return { ...party, isActive: true, updatedAt: now };
}
