/**
 * Financial Accounting context — نمودار حساب‌ها (chart of accounts).
 *
 * حساب‌ها در هر سازمان scope می‌شوند؛ کد حساب در هر سازمان منحصربه‌فرد است.
 * نوع حساب تعیین می‌کند کدام طرف دفتر (debit/credit) افزایش می‌دهد.
 */

import { FinancialError } from './errors.js';

/** انواع حساب دفتری. */
export const ACCOUNT_TYPES = [
  'asset',
  'liability',
  'equity',
  'revenue',
  'expense',
] as const;

/** نوع حساب دفتری. */
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** حساب دفتری. */
export interface Account {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  type: AccountType;
  parentAccountId: string | null;
  isActive: boolean;
  createdAt: string;
}

/** اعتبارسنجی ورودی ساخت حساب. */
export interface CreateAccountInput {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  type: AccountType;
  parentAccountId?: string | null;
  isActive?: boolean;
}

/** بررسی فرمت کد حساب: ۱ تا ۸ رقم، بدون صفر ابتدایی. */
function assertAccountCode(code: string): void {
  if (typeof code !== 'string' || !/^[1-9]\d{0,7}$/.test(code)) {
    throw new FinancialError('INVALID_ACCOUNT_CODE', 'کد حساب باید بین ۱ تا ۸ رقم و بدون صفر ابتدایی باشد.');
  }
}

/** بررسی نام حساب. */
function assertAccountName(name: string): void {
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 200) {
    throw new FinancialError('INVALID_ACCOUNT_NAME', 'نام حساب باید بین ۲ تا ۲۰۰ نویسه باشد.');
  }
}

/** ساخت حساب دفتری. */
export function createAccount(input: CreateAccountInput): Account {
  assertAccountCode(input.code);
  assertAccountName(input.name);
  if (!ACCOUNT_TYPES.includes(input.type)) {
    throw new FinancialError('INVALID_ACCOUNT_TYPE', 'نوع حساب نامعتبر است.');
  }
  if (input.parentAccountId !== undefined && input.parentAccountId !== null) {
    if (typeof input.parentAccountId !== 'string' || input.parentAccountId.length === 0) {
      throw new FinancialError('INVALID_ACCOUNT_PARENT', 'شناسه حساب والد نامعتبر است.');
    }
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    code: input.code,
    name: input.name.trim(),
    type: input.type,
    parentAccountId: input.parentAccountId ?? null,
    isActive: input.isActive ?? true,
    createdAt: new Date().toISOString(),
  };
}

/** ساخت حساب‌های سیستمی پیش‌فرض یک سازمان. */
export interface CreateDefaultAccountsInput {
  organizationId: string;
  idGenerator?: { generate(): string };
  now?: () => string;
}

/**
 * ساخت مجموعهٔ حساب‌های سیستمی پیش‌فرض.
 *
 * شامل: صندوق نقدی، بانک، حساب‌های دریافتنی/پرداختنی طرف‌حساب‌ها،
 * درآمد فروش، بهای تمام‌شده، هزینهٔ کالا و سود تجاری.
 */
export function createDefaultAccounts(input: CreateDefaultAccountsInput): Account[] {
  const generate = input.idGenerator ?? { generate: () => crypto.randomUUID() };
  const definitions: Array<{
    code: string;
    name: string;
    type: AccountType;
    parentAccountId: string | null;
  }> = [
    { code: '1000', name: 'صندوق نقدی', type: 'asset', parentAccountId: null },
    { code: '1100', name: 'بانک', type: 'asset', parentAccountId: null },
    { code: '1200', name: 'حساب‌های دریافتنی طرف‌حساب‌ها', type: 'asset', parentAccountId: null },
    { code: '1300', name: 'حساب‌های پرداختنی طرف‌حساب‌ها', type: 'liability', parentAccountId: null },
    { code: '2000', name: 'درآمد فروش', type: 'revenue', parentAccountId: null },
    { code: '2100', name: 'بهای تمام‌شده', type: 'expense', parentAccountId: null },
    { code: '3000', name: 'هزینهٔ کالا', type: 'expense', parentAccountId: null },
    { code: '3100', name: 'سود تجاری', type: 'equity', parentAccountId: null },
  ];
  return definitions.map((definition) => createAccount({
    id: generate.generate(),
    organizationId: input.organizationId,
    code: definition.code,
    name: definition.name,
    type: definition.type,
    parentAccountId: definition.parentAccountId,
    isActive: true,
  }));
}
