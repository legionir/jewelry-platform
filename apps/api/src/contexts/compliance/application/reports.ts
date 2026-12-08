/**
 * Compliance context — use caseهای گزارش‌های پیشرفته.
 *
 * گزارش فروش، موجودی و مالیات با فیلتر بازه زمانی و سازمان. منبع داده
 * تراکنش‌های POS و صورتحساب‌های contextهای دیگر است؛ برای جداسازی، این use
 * caseها فقط به پورت‌های خواندنی وابسته‌اند.
 */

import { sumMoney } from '../domain/invoice.js';
import type { InvoiceRepository } from './ports.js';

/** تراکنش خواندنی برای گزارش (ساختار حداقلی، مستقل از context دیگر). */
export interface ReportPosTransaction {
  readonly id: string;
  readonly organizationId: string;
  readonly type: 'sale' | 'return' | 'conversion';
  readonly totalAmount: string;
  readonly rateSnapshot: string;
  readonly createdAt: Date;
}

/** پورت خواندن تراکنش‌های POS برای گزارش. */
export interface ReportTransactionRepository {
  listByOrganization(organizationId: string): Promise<ReportPosTransaction[]>;
}

/** وابستگی‌های use caseهای گزارش. */
export interface ReportDeps {
  transactionRepository: ReportTransactionRepository;
  invoiceRepository: InvoiceRepository;
}

/** بازه زمانی گزارش (inclusive). */
export interface ReportPeriod {
  from: Date;
  to: Date;
}

/** خروجی گزارش فروش. */
export interface SalesReport {
  readonly organizationId: string;
  readonly from: Date;
  readonly to: Date;
  readonly saleCount: number;
  readonly returnCount: number;
  readonly conversionCount: number;
  /** جمع فروش (decimal دقیق). */
  readonly totalSales: string;
  /** جمع مرجوعی (decimal دقیق). */
  readonly totalReturns: string;
  /** خالص فروش = فروش − مرجوعی (decimal دقیق). */
  readonly netSales: string;
}

/** گزارش فروش با فیلتر بازه زمانی. */
export async function salesReportUseCase(
  deps: ReportDeps,
  input: { organizationId: string; period: ReportPeriod },
): Promise<SalesReport> {
  const transactions = await deps.transactionRepository.listByOrganization(
    input.organizationId,
  );
  const inPeriod = transactions.filter((t) => {
    const at = t.createdAt.getTime();
    return at >= input.period.from.getTime() && at <= input.period.to.getTime();
  });

  const sales = inPeriod.filter((t) => t.type === 'sale');
  const returns = inPeriod.filter((t) => t.type === 'return');
  const conversions = inPeriod.filter((t) => t.type === 'conversion');

  const totalSales = sumMoney(sales.map((t) => t.totalAmount));
  const totalReturns = sumMoney(returns.map((t) => t.totalAmount));

  return {
    organizationId: input.organizationId,
    from: input.period.from,
    to: input.period.to,
    saleCount: sales.length,
    returnCount: returns.length,
    conversionCount: conversions.length,
    totalSales,
    totalReturns,
    netSales: subtractMoney(totalSales, totalReturns),
  };
}

/** خروجی گزارش مالیات. */
export interface TaxReport {
  readonly organizationId: string;
  readonly from: Date;
  readonly to: Date;
  readonly invoiceCount: number;
  /** جمع مالیات صورتحساب‌های منتشرشده در بازه (decimal دقیق). */
  readonly totalTax: string;
  /** جمع مبلغ کل صورتحساب‌های منتشرشده در بازه (decimal دقیق). */
  readonly totalInvoiced: string;
}

/** گزارش مالیات از صورتحساب‌های منتشرشده. */
export async function taxReportUseCase(
  deps: ReportDeps,
  input: { organizationId: string; period: ReportPeriod },
): Promise<TaxReport> {
  const invoices = await deps.invoiceRepository.listByOrganization(input.organizationId);
  const issued = invoices.filter(
    (invoice) =>
      invoice.status === 'issued' &&
      invoice.issuedAt !== null &&
      invoice.issuedAt.getTime() >= input.period.from.getTime() &&
      invoice.issuedAt.getTime() <= input.period.to.getTime(),
  );

  return {
    organizationId: input.organizationId,
    from: input.period.from,
    to: input.period.to,
    invoiceCount: issued.length,
    totalTax: sumMoney(issued.flatMap((invoice) => invoice.items.map((i) => i.taxAmount))),
    totalInvoiced: sumMoney(issued.map((invoice) => invoice.totalAmount)),
  };
}

/** خروجی گزارش موجودی (ارزش‌گذاری با snapshot نرخ). */
export interface InventoryReport {
  readonly organizationId: string;
  readonly asOf: Date;
  readonly skuCount: number;
  /** جمع وزن موجودی (decimal دقیق، 4 اعشار). */
  readonly totalWeightG: string;
  /** ارزش موجودی با نرخ snapshot (decimal دقیق). */
  readonly totalValue: string;
}

/** پورت خواندن موجودی SKU برای گزارش. */
export interface ReportInventoryRepository {
  listByOrganization(organizationId: string): Promise<
    { skuId: string; weightG: string; rateSnapshot: string }[]
  >;
}

/** گزارش موجودی با ارزش‌گذاری snapshot (weight × rate). */
export async function inventoryReportUseCase(
  deps: ReportDeps & { inventoryRepository: ReportInventoryRepository },
  input: { organizationId: string; asOf?: Date },
): Promise<InventoryReport> {
  const rows = await deps.inventoryRepository.listByOrganization(input.organizationId);
  const totalWeightG = sumWeight(rows.map((row) => row.weightG));
  const totalValue = sumMoney(rows.map((row) => multiplyWeightRate(row.weightG, row.rateSnapshot)));
  return {
    organizationId: input.organizationId,
    asOf: input.asOf ?? new Date(),
    skuCount: rows.length,
    totalWeightG,
    totalValue,
  };
}

/** ضرب وزن (4 اعشار) در نرخ (تا 6 اعشار) و برگرداندن مبلغ با 2 اعشار. */
function multiplyWeightRate(weightG: string, rateSnapshot: string): string {
  const [wInt, wFrac = ''] = weightG.split('.');
  const wUnits = BigInt(wInt) * 10_000n + BigInt((wFrac + '0000').slice(0, 4));
  const [rInt, rFrac = ''] = rateSnapshot.split('.');
  const rUnits = BigInt(rInt) * 1_000_000n + BigInt((rFrac + '000000').slice(0, 6));
  const cents = (wUnits * rUnits) / 100_000_000n;
  const whole = cents / 100n;
  const rem = cents % 100n;
  return `${whole}.${rem.toString().padStart(2, '0')}`;
}

/** جمع وزن با decimal دقیق (4 رقم اعشار). */
function sumWeight(values: readonly string[]): string {
  let units = 0n;
  for (const value of values) {
    const [intPart, fracPart = ''] = value.split('.');
    const frac = (fracPart + '0000').slice(0, 4);
    units += BigInt(intPart) * 10_000n + BigInt(frac);
  }
  const whole = units / 10_000n;
  const rem = units % 10_000n;
  return `${whole}.${rem.toString().padStart(4, '0')}`;
}

/** تفریق دو مبلغ decimal (a − b، بدون منفی‌شدن زیر صفر). */
function subtractMoney(a: string, b: string): string {
  const centsA = toCentsInternal(a);
  const centsB = toCentsInternal(b);
  const diff = centsA >= centsB ? centsA - centsB : 0n;
  const whole = diff / 100n;
  const rem = diff % 100n;
  return `${whole}.${rem.toString().padStart(2, '0')}`;
}

function toCentsInternal(value: string): bigint {
  const [intPart, fracPart = ''] = value.split('.');
  const frac = (fracPart + '00').slice(0, 2);
  return BigInt(intPart) * 100n + BigInt(frac);
}
