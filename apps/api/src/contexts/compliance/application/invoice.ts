/**
 * Compliance context — use caseهای صورتحساب.
 *
 * ساخت صورتحساب از اقلام (وزن/عیار/نرخ/اجرت/مالیات) با decimal دقیق و snapshot
 * نرخ، انتشار با شماره‌گذاری idempotent. محاسبه جمع با BigInt انجام می‌شود و
 * هیچ floatی در مسیر پول نیست.
 */

import {
  createInvoice,
  issueInvoice,
  sumMoney,
  validateInvoiceItem,
  InvoiceStatus,
  type Invoice,
  type InvoiceItem,
} from '../domain/invoice.js';
import {
  InvoiceNotFoundError,
  InvoiceAlreadyIssuedError,
  DuplicateInvoiceNumberError,
  InvalidAmountError,
  EmptyInvoiceItemsError,
  InvoiceTotalMismatchError,
} from '../domain/errors.js';
import type { InvoiceRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use caseهای صورتحساب. */
export interface InvoiceDeps {
  invoiceRepository: InvoiceRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی ساخت صورتحساب. */
export interface CreateInvoiceInput {
  organizationId: string;
  items: readonly {
    skuId: string;
    weightG: string;
    fineness: number;
    rateSnapshot: string;
    wageAmount: string;
    taxAmount: string;
    lineTotal: string;
  }[];
  createdByUserId: string;
}

/** ساخت صورتحساب draft از اقلام. */
export async function createInvoiceUseCase(
  deps: InvoiceDeps,
  input: CreateInvoiceInput,
): Promise<{ invoice: Invoice }> {
  if (input.items.length === 0) {
    throw new EmptyInvoiceItemsError();
  }

  const items: InvoiceItem[] = input.items.map((item) => ({
    skuId: item.skuId,
    weightG: item.weightG,
    fineness: item.fineness,
    rateSnapshot: item.rateSnapshot,
    wageAmount: item.wageAmount,
    taxAmount: item.taxAmount,
    lineTotal: item.lineTotal,
  }));
  for (const item of items) {
    try {
      validateInvoiceItem(item);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'INVALID';
      const [kind, value] = message.split(':');
      if (kind === 'INVALID_WEIGHT') {
        throw new InvalidAmountError('weight_g', value);
      }
      if (kind === 'INVALID_FINENESS') {
        throw new InvalidAmountError('fineness', value);
      }
      if (kind === 'INVALID_RATE') {
        throw new InvalidAmountError('rate_snapshot', value);
      }
      throw new InvalidAmountError('amount', value);
    }
  }

  // جمع اجزا باید با جمع lineTotal اقلام بخواند (decimal دقیق).
  const totalAmount = sumMoney(items.map((item) => item.lineTotal));

  const invoice = createInvoice({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    items,
    createdByUserId: input.createdByUserId,
    createdAt: deps.clock.now(),
  });
  const withTotal: Invoice = { ...invoice, totalAmount };

  await deps.invoiceRepository.create(withTotal);
  return { invoice: withTotal };
}

/** ورودی انتشار صورتحساب. */
export interface IssueInvoiceInput {
  organizationId: string;
  invoiceId: string;
  /** شماره صورتحساب (idempotent: تکرار همان شماره همان نتیجه را می‌دهد). */
  invoiceNumber: string;
}

/** انتشار صورتحساب با شماره‌گذاری idempotent. */
export async function issueInvoiceUseCase(
  deps: InvoiceDeps,
  input: IssueInvoiceInput,
): Promise<{ invoice: Invoice }> {
  const invoice = await deps.invoiceRepository.findById(input.invoiceId, input.organizationId);
  if (!invoice || invoice.organizationId !== input.organizationId) {
    throw new InvoiceNotFoundError(input.invoiceId);
  }

  // idempotency: انتشار مجدد همان صورتحساب با همان شماره، همان نتیجه.
  if (invoice.status === InvoiceStatus.Issued) {
    if (invoice.invoiceNumber === input.invoiceNumber) {
      return { invoice };
    }
    throw new InvoiceAlreadyIssuedError(invoice.id);
  }

  const existing = await deps.invoiceRepository.findByNumber(
    input.organizationId,
    input.invoiceNumber,
  );
  if (existing && existing.id !== invoice.id) {
    throw new DuplicateInvoiceNumberError(input.invoiceNumber);
  }

  const issued = issueInvoice(invoice, input.invoiceNumber, deps.clock.now());
  await deps.invoiceRepository.update(issued);
  return { invoice: issued };
}

/** خواندن یک صورتحساب. */
export async function getInvoiceUseCase(
  deps: InvoiceDeps,
  input: { organizationId: string; invoiceId: string },
): Promise<{ invoice: Invoice }> {
  const invoice = await deps.invoiceRepository.findById(input.invoiceId, input.organizationId);
  if (!invoice || invoice.organizationId !== input.organizationId) {
    throw new InvoiceNotFoundError(input.invoiceId);
  }
  return { invoice };
}

/** محاسبه جمع اجزا برای یک قلم (کالا + اجرت + مالیات) — decimal دقیق. */
export function computeLineTotal(input: {
  weightG: string;
  rateSnapshot: string;
  wageAmount: string;
  taxAmount: string;
}): string {
  const [weightInt, weightFrac = ''] = input.weightG.split('.');
  const weightFrac4 = (weightFrac + '0000').slice(0, 4);
  const [rateInt, rateFrac = ''] = input.rateSnapshot.split('.');
  const rateFrac4 = (rateFrac + '0000').slice(0, 4);

  // metal = weight * rate با مقیاس 8 رقم اعشار (4+4).
  const metalScaled =
    BigInt(weightInt + weightFrac4) * BigInt(rateInt + rateFrac4);
  // حاصل ×10^8 است؛ برای رسیدن به سنت (×10^2) باید بر 10^6 تقسیم کنیم.
  const metal = metalScaled / 1_000_000n; // گرد کردن نیم‌واحد به مقیاس 2 اعشار
  const remainder = metalScaled % 1_000_000n;
  const metalRounded = remainder >= 500_000n ? metal + 1n : metal;

  const wage = toCents(input.wageAmount);
  const tax = toCents(input.taxAmount);
  return fromCents(metalRounded + wage + tax);
}

/** تبدیل رشته decimal (2 اعشار) به cent. */
function toCents(value: string): bigint {
  const [intPart, fracPart = ''] = value.split('.');
  const frac = (fracPart + '00').slice(0, 2);
  return BigInt(intPart) * 100n + BigInt(frac);
}

/** تبدیل cent به رشته decimal با 2 اعشار. */
function fromCents(cents: bigint): string {
  const whole = cents / 100n;
  const rem = cents % 100n;
  return `${whole}.${rem.toString().padStart(2, '0')}`;
}

/** بررسی خواندن جمع اجزا با مبلغ کل (برای تست و اعتبارسنجی). */
export function assertInvoiceTotalsMatch(invoice: Invoice): void {
  const expected = sumMoney(invoice.items.map((item) => item.lineTotal));
  if (expected !== invoice.totalAmount) {
    throw new InvoiceTotalMismatchError(invoice.totalAmount, expected);
  }
}
