/**
 * Financial Accounting context — پیاده‌ای in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود. دفتر ورودی
 * append-only است: سند posted هرگز بازنویسی/حذف نمی‌شود؛ ایجاد دوبارهٔ یک
 * شناسهٔ posted با AlreadyPostedError رد می‌شود و اصلاح فقط با reversal انجام می‌شود.
 */

import { AlreadyPostedError } from '../domain/errors.js';
import type { Account } from '../domain/chart-of-accounts.js';
import type { JournalEntry } from '../domain/journal-entry.js';
import type { PartyLedgerEntry } from '../domain/party-subledger.js';
import type { Payment, Receipt, ChequeStatus } from '../domain/receipt-payment.js';
import type { FiscalPeriod } from '../domain/fiscal-period.js';
import type { ReconciliationCount, ReconciliationAdjustment } from '../domain/reconciliation.js';
import type { AuditEntry, JournalReview } from '../domain/audit.js';
import type {
  AccountRepository,
  JournalEntryRepository,
  PartyLedgerRepository,
  PaymentRepository,
  ReceiptRepository,
  FiscalPeriodRepository,
  ReconciliationRepository,
  AuditRepository,
  JournalReviewRepository,
} from '../application/ports.js';

/** repository in-memory حساب‌های دفتری. */
export class InMemoryAccountRepository implements AccountRepository {
  private readonly accounts = new Map<string, Account>();

  async create(account: Account): Promise<Account> {
    this.accounts.set(account.id, account);
    return account;
  }

  async findById(organizationId: string, id: string): Promise<Account | null> {
    const account = this.accounts.get(id);
    if (account === undefined || account.organizationId !== organizationId) {
      return null;
    }
    return account;
  }

  async findByCode(organizationId: string, code: string): Promise<Account | null> {
    for (const account of this.accounts.values()) {
      if (account.organizationId === organizationId && account.code === code) {
        return account;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string): Promise<Account[]> {
    return [...this.accounts.values()].filter((account) => account.organizationId === organizationId);
  }
}

/** repository in-memory دفترهای ورودی. */
export class InMemoryJournalEntryRepository implements JournalEntryRepository {
  private readonly entries = new Map<string, JournalEntry>();

  async create(entry: JournalEntry): Promise<JournalEntry> {
    const existing = this.entries.get(entry.id);
    if (existing !== undefined && existing.status === 'posted') {
      throw new AlreadyPostedError(entry.id);
    }
    this.entries.set(entry.id, entry);
    return entry;
  }

  async findById(organizationId: string, id: string): Promise<JournalEntry | null> {
    const entry = this.entries.get(id);
    if (entry === undefined || entry.organizationId !== organizationId) {
      return null;
    }
    return entry;
  }

  async listByOrganization(organizationId: string): Promise<JournalEntry[]> {
    return [...this.entries.values()].filter((entry) => entry.organizationId === organizationId);
  }

  async listReversalsOf(organizationId: string, journalEntryId: string): Promise<JournalEntry[]> {
    return [...this.entries.values()]
      .filter((entry) => entry.organizationId === organizationId && entry.reversalOfId === journalEntryId);
  }
}

/** repository in-memory زیرمجموعهٔ طرف‌حساب. */
export class InMemoryPartyLedgerRepository implements PartyLedgerRepository {
  private readonly entries = new Map<string, PartyLedgerEntry>();

  async create(entry: PartyLedgerEntry): Promise<PartyLedgerEntry> {
    this.entries.set(entry.id, entry);
    return entry;
  }

  async listByParty(organizationId: string, partyId: string): Promise<PartyLedgerEntry[]> {
    return [...this.entries.values()].filter(
      (entry) => entry.organizationId === organizationId && entry.partyId === partyId,
    );
  }
}

/** repository in-memory رسیدها. */
export class InMemoryReceiptRepository implements ReceiptRepository {
  private readonly receipts = new Map<string, Receipt>();

  async create(receipt: Receipt): Promise<Receipt> {
    this.receipts.set(receipt.id, receipt);
    return receipt;
  }

  async findById(organizationId: string, id: string): Promise<Receipt | null> {
    const receipt = this.receipts.get(id);
    if (receipt === undefined || receipt.organizationId !== organizationId) {
      return null;
    }
    return receipt;
  }

  async listByOrganization(organizationId: string): Promise<Receipt[]> {
    return [...this.receipts.values()].filter((receipt) => receipt.organizationId === organizationId);
  }

  async updateChequeStatus(id: string, status: ChequeStatus): Promise<void> {
    const receipt = this.receipts.get(id);
    if (receipt === undefined) return;
    this.receipts.set(id, { ...receipt, chequeStatus: status });
  }
}

/** repository in-memory پرداخت‌ها. */
export class InMemoryPaymentRepository implements PaymentRepository {
  private readonly payments = new Map<string, Payment>();

  async create(payment: Payment): Promise<Payment> {
    this.payments.set(payment.id, payment);
    return payment;
  }

  async findById(organizationId: string, id: string): Promise<Payment | null> {
    const payment = this.payments.get(id);
    if (payment === undefined || payment.organizationId !== organizationId) {
      return null;
    }
    return payment;
  }

  async listByOrganization(organizationId: string): Promise<Payment[]> {
    return [...this.payments.values()].filter((payment) => payment.organizationId === organizationId);
  }

  async updateChequeStatus(id: string, status: ChequeStatus): Promise<void> {
    const payment = this.payments.get(id);
    if (payment === undefined) return;
    this.payments.set(id, { ...payment, chequeStatus: status });
  }
}

/** repository in-memory دوره‌های حسابداری. */
export class InMemoryFiscalPeriodRepository implements FiscalPeriodRepository {
  private readonly periods = new Map<string, FiscalPeriod>();

  async create(period: FiscalPeriod): Promise<FiscalPeriod> {
    this.periods.set(period.id, period);
    return period;
  }

  async findById(organizationId: string, id: string): Promise<FiscalPeriod | null> {
    const period = this.periods.get(id);
    if (period === undefined || period.organizationId !== organizationId) {
      return null;
    }
    return period;
  }

  async listByOrganization(organizationId: string): Promise<FiscalPeriod[]> {
    return [...this.periods.values()].filter((period) => period.organizationId === organizationId);
  }

  async listByYear(organizationId: string, fiscalYear: number): Promise<FiscalPeriod[]> {
    return [...this.periods.values()].filter(
      (period) => period.organizationId === organizationId && period.fiscalYear === fiscalYear,
    );
  }
}

/** repository in-memory شمارش‌های واقعی و adjustmentها. */
export class InMemoryReconciliationRepository implements ReconciliationRepository {
  private readonly counts = new Map<string, ReconciliationCount>();
  private readonly adjustments = new Map<string, ReconciliationAdjustment>();

  async createCount(count: ReconciliationCount): Promise<ReconciliationCount> {
    this.counts.set(count.id, count);
    return count;
  }

  async findCountById(organizationId: string, id: string): Promise<ReconciliationCount | null> {
    const count = this.counts.get(id);
    if (count === undefined || count.organizationId !== organizationId) {
      return null;
    }
    return count;
  }

  async listCountsByOrganization(organizationId: string): Promise<ReconciliationCount[]> {
    return [...this.counts.values()].filter((count) => count.organizationId === organizationId);
  }

  async createAdjustment(adjustment: ReconciliationAdjustment): Promise<ReconciliationAdjustment> {
    this.adjustments.set(adjustment.id, adjustment);
    return adjustment;
  }

  async findAdjustmentByCountId(organizationId: string, countId: string): Promise<ReconciliationAdjustment | null> {
    for (const adjustment of this.adjustments.values()) {
      if (adjustment.organizationId === organizationId && adjustment.countId === countId) return adjustment;
    }
    return null;
  }

  async listAdjustmentsByOrganization(organizationId: string): Promise<ReconciliationAdjustment[]> {
    return [...this.adjustments.values()].filter((adjustment) => adjustment.organizationId === organizationId);
  }
}

/** repository in-memory دفتر audit. */
export class InMemoryAuditRepository implements AuditRepository {
  private readonly entries: AuditEntry[] = [];

  async append(entry: AuditEntry): Promise<AuditEntry> {
    this.entries.push(entry);
    return entry;
  }

  async listByOrganization(organizationId: string): Promise<AuditEntry[]> {
    return this.entries.filter((entry) => entry.organizationId === organizationId);
  }
}

/** repository in-memory رکوردهای بازبینی. */
export class InMemoryJournalReviewRepository implements JournalReviewRepository {
  private readonly reviews = new Map<string, JournalReview>();

  async create(review: JournalReview): Promise<JournalReview> {
    this.reviews.set(review.id, review);
    return review;
  }

  async listByJournalEntry(organizationId: string, journalEntryId: string): Promise<JournalReview[]> {
    return [...this.reviews.values()].filter(
      (review) => review.organizationId === organizationId && review.journalEntryId === journalEntryId,
    );
  }
}
