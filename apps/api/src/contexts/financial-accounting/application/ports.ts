/**
 * Financial Accounting context — پورت‌های خروجی (repository interfaces).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه
 * in-memory جایگزین می‌شود.
 */

import type { Account } from '../domain/chart-of-accounts.js';
import type { JournalEntry } from '../domain/journal-entry.js';
import type { PartyLedgerEntry } from '../domain/party-subledger.js';
import type { Payment, Receipt, ChequeStatus } from '../domain/receipt-payment.js';
import type { FiscalPeriod } from '../domain/fiscal-period.js';
import type { ReconciliationCount, ReconciliationAdjustment } from '../domain/reconciliation.js';
import type { AuditEntry } from '../domain/audit.js';
import type { JournalReview } from '../domain/audit.js';

/** پورت دسترسی به نمودار حساب‌ها. */
export interface AccountRepository {
  create(account: Account): Promise<Account>;
  findById(organizationId: string, id: string): Promise<Account | null>;
  findByCode(organizationId: string, code: string): Promise<Account | null>;
  listByOrganization(organizationId: string): Promise<Account[]>;
}

/** پورت دسترسی به دفترهای ورودی — append-only برای posted. */
export interface JournalEntryRepository {
  create(entry: JournalEntry): Promise<JournalEntry>;
  findById(organizationId: string, id: string): Promise<JournalEntry | null>;
  listByOrganization(organizationId: string): Promise<JournalEntry[]>;
  /** معکوس‌های یک دفتر ورودی (برای idempotent بودن reversal). */
  listReversalsOf(organizationId: string, journalEntryId: string): Promise<JournalEntry[]>;
}

/** پورت دسترسی به زیرمجموعهٔ طرف‌حساب. */
export interface PartyLedgerRepository {
  create(entry: PartyLedgerEntry): Promise<PartyLedgerEntry>;
  listByParty(organizationId: string, partyId: string): Promise<PartyLedgerEntry[]>;
}

/** پورت دسترسی به رسیدها. */
export interface ReceiptRepository {
  create(receipt: Receipt): Promise<Receipt>;
  findById(organizationId: string, id: string): Promise<Receipt | null>;
  listByOrganization(organizationId: string): Promise<Receipt[]>;
  /** تغییر وضعیت چک (pending → cleared | bounced). */
  updateChequeStatus(id: string, status: ChequeStatus): Promise<void>;
}

/** پورت دسترسی به پرداخت‌ها. */
export interface PaymentRepository {
  create(payment: Payment): Promise<Payment>;
  findById(organizationId: string, id: string): Promise<Payment | null>;
  listByOrganization(organizationId: string): Promise<Payment[]>;
  /** تغییر وضعیت چک (pending → cleared | bounced). */
  updateChequeStatus(id: string, status: ChequeStatus): Promise<void>;
}

/** پورت دسترسی به دوره‌های حسابداری. */
export interface FiscalPeriodRepository {
  create(period: FiscalPeriod): Promise<FiscalPeriod>;
  findById(organizationId: string, id: string): Promise<FiscalPeriod | null>;
  listByOrganization(organizationId: string): Promise<FiscalPeriod[]>;
  listByYear(organizationId: string, fiscalYear: number): Promise<FiscalPeriod[]>;
}

/** پورت دسترسی به شمارش‌های واقعی و adjustmentها. */
export interface ReconciliationRepository {
  createCount(count: ReconciliationCount): Promise<ReconciliationCount>;
  findCountById(organizationId: string, id: string): Promise<ReconciliationCount | null>;
  listCountsByOrganization(organizationId: string): Promise<ReconciliationCount[]>;
  createAdjustment(adjustment: ReconciliationAdjustment): Promise<ReconciliationAdjustment>;
  /** adjustment موجود برای یک شمارش (برای جلوگیری از تعدیل دوبارهٔ یک مغایرت). */
  findAdjustmentByCountId(organizationId: string, countId: string): Promise<ReconciliationAdjustment | null>;
  listAdjustmentsByOrganization(organizationId: string): Promise<ReconciliationAdjustment[]>;
}

/** پورت دسترسی به دفتر audit. */
export interface AuditRepository {
  append(entry: AuditEntry): Promise<AuditEntry>;
  listByOrganization(organizationId: string): Promise<AuditEntry[]>;
}

/** پورت دسترسی به رکوردهای بازبینی دفتر. */
export interface JournalReviewRepository {
  create(review: JournalReview): Promise<JournalReview>;
  listByJournalEntry(organizationId: string, journalEntryId: string): Promise<JournalReview[]>;
}

/** تولیدکنندهٔ شناسهٔ یکتا. */
export interface IdGenerator {
  generate(): string;
}

/** ساعت قابل جایگزینی. */
export interface Clock {
  now(): Date;
}

