/**
 * Financial Accounting context — گزارش‌های خواندنی بر پایهٔ خطوط دفتر.
 *
 * هیچ عددی در این فایل ذخیره نمی‌شود؛ همهٔ گزارش‌ها از journal lines
 * محاسبه می‌شوند (cache فقط projection مجاز است).
 */

import { formatSignedAmountRial, parseAmountRial } from './amount.js';
import { FinancialError } from './errors.js';
import type { JournalLine } from './journal-entry.js';

/** یک ردیف ترازنامه. */
export interface TrialBalanceRow {
  accountId: string;
  debitRial: string;
  creditRial: string;
  netRial: string;
}

/** ترازنامهٔ کل. */
export interface TrialBalance {
  rows: TrialBalanceRow[];
  debitRial: string;
  creditRial: string;
  balanced: boolean;
}

/** یک ردیف گزارش طرف‌حساب. */
export interface PartyLedgerReportRow {
  partyId: string;
  debitRial: string;
  creditRial: string;
  netRial: string;
}

/** باکتِ سن‌آبندی برای گزارش Aging. */
export interface AgingBucketSpec {
  label: string;
  /** حداکثر سن روزها؛ null یعنی «بیشتر از همه». */
  maxDays: number | null;
}

/** یک ردیف گزارش Aging. */
export interface AgingRow {
  partyId: string;
  bucket: string;
  debitRial: string;
  creditRial: string;
  netRial: string;
}

/** باکت‌های پیش‌فرض آبن‌آبندی. */
export const DEFAULT_AGING_BUCKETS: readonly AgingBucketSpec[] = [
  { label: 'current', maxDays: 0 },
  { label: '1-30', maxDays: 30 },
  { label: '31-60', maxDays: 60 },
  { label: '61-90', maxDays: 90 },
  { label: '90+', maxDays: null },
];

function assertBucketSpec(entries: readonly AgingBucketSpec[]): void {
  if (entries.length === 0) {
    throw new FinancialError('INVALID_AGING_BUCKETS', 'حداقل یک باکت برای گزارش Aging لازم است.');
  }
  for (const bucket of entries) {
    if (typeof bucket.label !== 'string' || bucket.label.trim().length === 0) {
      throw new FinancialError('INVALID_AGING_BUCKETS', 'برچسب باکت Aging نامعتبر است.');
    }
    if (bucket.maxDays !== null && (!Number.isInteger(bucket.maxDays) || bucket.maxDays < 0)) {
      throw new FinancialError('INVALID_AGING_BUCKETS', 'مرز باکت Aging نامعتبر است.');
    }
  }
}

/** ترازنامهٔ کل بر پایهٔ خطوط دفتر. */
export function computeTrialBalance(lines: readonly JournalLine[]): TrialBalance {
  const debit = new Map<string, bigint>();
  const credit = new Map<string, bigint>();
  for (const line of lines) {
    const amount = parseAmountRial(line.amountRial);
    const bucket = line.direction === 'debit' ? debit : credit;
    bucket.set(line.accountId, (bucket.get(line.accountId) ?? 0n) + amount);
  }
  const accountIds = [...new Set([...debit.keys(), ...credit.keys()])].sort();
  const rows: TrialBalanceRow[] = accountIds.map((accountId) => {
    const debitAmount = debit.get(accountId) ?? 0n;
    const creditAmount = credit.get(accountId) ?? 0n;
    return {
      accountId,
      debitRial: debitAmount.toString(),
      creditRial: creditAmount.toString(),
      netRial: formatSignedAmountRial(debitAmount - creditAmount),
    };
  });
  const totalDebit = [...debit.values()].reduce((sum, value) => sum + value, 0n);
  const totalCredit = [...credit.values()].reduce((sum, value) => sum + value, 0n);
  return {
    rows,
    debitRial: totalDebit.toString(),
    creditRial: totalCredit.toString(),
    balanced: totalDebit === totalCredit,
  };
}

/** گزارش طرف‌حساب بر پایهٔ خطوط دفتر. */
export function computePartyLedgerReport(lines: readonly JournalLine[]): PartyLedgerReportRow[] {
  const debit = new Map<string, bigint>();
  const credit = new Map<string, bigint>();
  for (const line of lines) {
    if (line.partyId === undefined) continue;
    const amount = parseAmountRial(line.amountRial);
    const bucket = line.direction === 'debit' ? debit : credit;
    bucket.set(line.partyId, (bucket.get(line.partyId) ?? 0n) + amount);
  }
  return [...new Set([...debit.keys(), ...credit.keys()])]
    .sort()
    .map((partyId) => {
      const debitAmount = debit.get(partyId) ?? 0n;
      const creditAmount = credit.get(partyId) ?? 0n;
      return {
        partyId,
        debitRial: debitAmount.toString(),
        creditRial: creditAmount.toString(),
        netRial: formatSignedAmountRial(debitAmount - creditAmount),
      };
    });
}

/** گزارش Aging بر پایهٔ سن خطوط دفتر تا تاریخ مشخص‌شده. */
export function computeAgingReport(
  lines: readonly JournalLine[],
  asOfDate: string,
  buckets: readonly { label: string; maxDays: number | null }[] = DEFAULT_AGING_BUCKETS,
  /** تاریخ هر خط، موازی با آرایهٔ lines (از دادهٔ دفتر ساخته می‌شود). */
  dates: readonly (string | null | undefined)[] = [],
): AgingRow[] {
  assertBucketSpec(buckets);
  const asOf = Date.parse(asOfDate);
  if (Number.isNaN(asOf)) {
    throw new FinancialError('INVALID_AGING_DATE', 'تاریخ محاسبهٔ Aging نامعتبر است.');
  }
  const debit = new Map<string, bigint>();
  const credit = new Map<string, bigint>();
  const bucketOf = new Map<string, string>();
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.partyId === undefined) continue;
    const posted = Date.parse(dates[index] ?? '');
    if (Number.isNaN(posted)) continue;
    // خطی که تاریخش بعد از asOfDate است هنوز در گزارش سن نیامده است.
    if (posted > asOf) continue;
    const ageDays = Math.floor((asOf - posted) / 86_400_000);
    const bucket = buckets.find((candidate) => candidate.maxDays === null || ageDays <= candidate.maxDays);
    if (bucket === undefined) continue;
    const key = `${line.partyId}|${bucket.label}`;
    bucketOf.set(key, bucket.label);
    const amount = parseAmountRial(line.amountRial);
    const target = line.direction === 'debit' ? debit : credit;
    target.set(key, (target.get(key) ?? 0n) + amount);
  }
  return [...bucketOf.keys()].sort().map((key) => {
    const [partyId, bucket] = key.split('|');
    const debitAmount = debit.get(key) ?? 0n;
    const creditAmount = credit.get(key) ?? 0n;
    return {
      partyId: partyId ?? '',
      bucket: bucket ?? '',
      debitRial: debitAmount.toString(),
      creditRial: creditAmount.toString(),
      netRial: formatSignedAmountRial(debitAmount - creditAmount),
    };
  });
}
