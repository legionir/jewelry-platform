/**
 * Financial accounting — پیاده‌سازی Kysely روی جداول accounts،
 * journal_entries/journal_lines، party_ledger_entries، fa_receipts،
 * fa_payments، fiscal_periods، reconciliation_counts/adjustments،
 * fa_audit_entries و journal_reviews.
 *
 * تاریخ‌های `date` (رشته YYYY-MM-DD در دامنه) پس از خواندن به همان قالب
 * برمی‌گردند تا قرارداد دامنه با نوع ستون Postgres یکی شود.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import { AlreadyPostedError } from '../domain/errors.js';
import type { Account, AccountType } from '../domain/chart-of-accounts.js';
import type { JournalEntry, JournalLine, JournalStatus } from '../domain/journal-entry.js';
import type { PartyLedgerEntry } from '../domain/party-subledger.js';
import type { Receipt, Payment, ChequeStatus, PaymentMethod } from '../domain/receipt-payment.js';
import type { FiscalPeriod, PeriodCarryForward } from '../domain/fiscal-period.js';
import type { ReconciliationCount, ReconciliationAdjustment, ReconciliationStatus } from '../domain/reconciliation.js';
import type { AuditEntry, JournalReview } from '../domain/audit.js';
import type {
  AccountRepository, JournalEntryRepository, PartyLedgerRepository, PaymentRepository,
  ReceiptRepository, FiscalPeriodRepository, ReconciliationRepository, AuditRepository,
  JournalReviewRepository,
} from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;
const str = (v: unknown): string => String(v);
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());
const optIso = (v: unknown): string | null =>
  v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString();
/** `date` ستون در pg به Date تبدیل می‌شود؛ دامنه رشته YYYY-MM-DD می‌خواهد. */
const day = (v: unknown): string => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const optDay = (v: unknown): string | null => (v === null || v === undefined ? null : day(v));
const json = (v: unknown): unknown => (typeof v === 'string' ? JSON.parse(v) : v);

function toAccount(r: Row): Account {
  return {
    id: str(r.id), organizationId: str(r.organization_id), code: str(r.code), name: str(r.name),
    type: str(r.type) as AccountType, parentAccountId: optStr(r.parent_account_id),
    isActive: Boolean(r.is_active), createdAt: iso(r.created_at),
  };
}

function toEntry(r: Row, lines: Row[]): JournalEntry {
  return {
    id: str(r.id), organizationId: str(r.organization_id), number: str(r.number), date: day(r.date),
    description: str(r.description),
    lines: lines
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .map((l): JournalLine => ({
        accountId: str(l.account_id), direction: str(l.direction) as JournalLine['direction'],
        amountRial: str(l.amount_rial), description: str(l.description),
        ...(l.party_id !== null && l.party_id !== undefined ? { partyId: str(l.party_id) } : {}),
      })),
    status: str(r.status) as JournalStatus, reversalOfId: optStr(r.reversal_of_id),
    postedAt: optIso(r.posted_at), postedBy: optStr(r.posted_by), createdAt: iso(r.created_at),
  };
}

function toCounterparty<T extends Receipt | Payment>(r: Row, type: T['type']): T {
  return {
    id: str(r.id), organizationId: str(r.organization_id), partyId: str(r.party_id), type,
    amountRial: str(r.amount_rial), method: str(r.method) as PaymentMethod,
    chequeNumber: optStr(r.cheque_number), chequeDueDate: optDay(r.cheque_due_date),
    chequeStatus: (r.cheque_status === null || r.cheque_status === undefined
      ? null
      : str(r.cheque_status)) as ChequeStatus | null,
    journalEntryId: str(r.journal_entry_id), postedAt: iso(r.posted_at), createdAt: iso(r.created_at),
  } as unknown as T;
}

function toPeriod(r: Row): FiscalPeriod {
  const cf = r.carry_forward === null || r.carry_forward === undefined
    ? null
    : (json(r.carry_forward) as PeriodCarryForward);
  return {
    id: str(r.id), organizationId: str(r.organization_id), fiscalYear: Number(r.fiscal_year),
    sequence: Number(r.sequence), label: str(r.label), startDate: day(r.start_date), endDate: day(r.end_date),
    status: str(r.status) as FiscalPeriod['status'], closedAt: optIso(r.closed_at), closedBy: optStr(r.closed_by),
    reopenReason: optStr(r.reopen_reason), reopenedAt: optIso(r.reopened_at), reopenedBy: optStr(r.reopened_by),
    carryForward: cf, createdAt: iso(r.created_at),
  };
}

function toCount(r: Row): ReconciliationCount {
  const note = optStr(r.note);
  return {
    id: str(r.id), organizationId: str(r.organization_id), accountId: str(r.account_id),
    countedAt: iso(r.counted_at), countedBy: str(r.counted_by), witnessedBy: str(r.witnessed_by),
    location: str(r.location ?? ''), method: str(r.method ?? ''),
    ledgerAmountRial: str(r.ledger_amount_rial), physicalAmountRial: str(r.physical_amount_rial),
    differenceRial: str(r.difference_rial ?? '0'), status: str(r.status) as ReconciliationStatus,
    adjustmentId: optStr(r.adjustment_id), ...(note !== null ? { note } : {}),
  };
}

function toAdjustment(r: Row): ReconciliationAdjustment {
  return {
    id: str(r.id), organizationId: str(r.organization_id), countId: str(r.count_id),
    journalEntryId: str(r.journal_entry_id), amountRial: str(r.amount_rial), reason: str(r.reason),
    approvedBy: str(r.approved_by), createdAt: iso(r.created_at),
  };
}

function toAudit(r: Row): AuditEntry {
  return {
    id: str(r.id), organizationId: str(r.organization_id), action: str(r.action),
    entityType: str(r.entity_type), entityId: str(r.entity_id), actorId: str(r.actor_id),
    occurredAt: iso(r.occurred_at), details: (json(r.details) ?? {}) as AuditEntry['details'],
    previousHash: optStr(r.previous_hash), hash: str(r.hash),
  };
}

function toReview(r: Row): JournalReview {
  return {
    id: str(r.id), organizationId: str(r.organization_id), journalEntryId: str(r.journal_entry_id),
    reviewerId: str(r.reviewer_id), decision: str(r.decision) as JournalReview['decision'],
    comment: optStr(r.comment), reviewedAt: iso(r.reviewed_at), auditEntryId: str(r.audit_entry_id),
  };
}

export class KyselyAccountRepository implements AccountRepository {
  constructor(private readonly d: Db) {}
  async create(a: Account): Promise<Account> {
    await withEffectiveTenant(this.d, a.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('accounts').values({
        id: a.id, organization_id: a.organizationId, code: a.code, name: a.name, type: a.type,
        parent_account_id: a.parentAccountId, is_active: a.isActive, created_at: a.createdAt,
      } as never).execute();
    });
    return a;
  }
  async findById(organizationId: string, id: string): Promise<Account | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('accounts').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toAccount(row as Row);
  }
  async findByCode(organizationId: string, code: string): Promise<Account | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('accounts').selectAll().where('code', '=', code).executeTakeFirst());
    return row === undefined ? null : toAccount(row as Row);
  }
  async listByOrganization(organizationId: string): Promise<Account[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('accounts').selectAll().orderBy('code', 'asc').execute());
    return rows.map((r) => toAccount(r as Row));
  }
}

export class KyselyJournalEntryRepository implements JournalEntryRepository {
  constructor(private readonly d: Db) {}
  async create(entry: JournalEntry): Promise<JournalEntry> {
    await withEffectiveTenant(this.d, entry.organizationId, async (trx) => {
      const tx = trx as unknown as Db;
      const existing = await tx.selectFrom('journal_entries').select(['id', 'status']).where('id', '=', entry.id)
        .executeTakeFirst();
      if (existing !== undefined && String(existing.status) === 'posted') throw new AlreadyPostedError(entry.id);
      if (existing !== undefined) {
        await tx.deleteFrom('journal_lines').where('journal_entry_id', '=', entry.id).execute();
        await tx.updateTable('journal_entries').set({
          number: entry.number, date: entry.date, description: entry.description, status: entry.status,
          reversal_of_id: entry.reversalOfId, posted_at: entry.postedAt, posted_by: entry.postedBy,
        } as never).where('id', '=', entry.id).execute();
      } else {
        await tx.insertInto('journal_entries').values({
          id: entry.id, organization_id: entry.organizationId, number: entry.number, date: entry.date,
          description: entry.description, status: entry.status, reversal_of_id: entry.reversalOfId,
          posted_at: entry.postedAt, posted_by: entry.postedBy, created_at: entry.createdAt,
        } as never).execute();
      }
      if (entry.lines.length > 0) {
        await tx.insertInto('journal_lines').values(entry.lines.map((l) => ({
          id: crypto.randomUUID(),
          journal_entry_id: entry.id, account_id: l.accountId, direction: l.direction,
          amount_rial: l.amountRial, description: l.description, party_id: l.partyId ?? null,
        })) as never).execute();
      }
    });
    return entry;
  }
  async findById(organizationId: string, id: string): Promise<JournalEntry | null> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const tx = trx as unknown as Db;
      const row = await tx.selectFrom('journal_entries').selectAll().where('id', '=', id).executeTakeFirst();
      if (row === undefined) return null;
      const lines = await tx.selectFrom('journal_lines').selectAll().where('journal_entry_id', '=', id).execute();
      return toEntry(row as Row, lines as Row[]);
    });
  }
  async listByOrganization(organizationId: string): Promise<JournalEntry[]> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const tx = trx as unknown as Db;
      const rows = await tx.selectFrom('journal_entries').selectAll().orderBy('created_at', 'asc').execute();
      const ids = rows.map((r) => String(r.id));
      const lines = ids.length === 0
        ? []
        : await tx.selectFrom('journal_lines').selectAll().where('journal_entry_id', 'in', ids).execute();
      return rows.map((r) => toEntry(r as Row, (lines as Row[]).filter((l) => String(l.journal_entry_id) === String(r.id))));
    });
  }
  async listReversalsOf(organizationId: string, journalEntryId: string): Promise<JournalEntry[]> {
    return withEffectiveTenant(this.d, journalEntryId.length > 0 ? organizationId : organizationId, async (trx) => {
      const tx = trx as unknown as Db;
      const rows = await tx.selectFrom('journal_entries').selectAll().where('reversal_of_id', '=', journalEntryId).execute();
      if (rows.length === 0) return [];
      const ids = rows.map((r) => String(r.id));
      const lines = await tx.selectFrom('journal_lines').selectAll().where('journal_entry_id', 'in', ids).execute();
      return rows.map((r) => toEntry(r as Row, (lines as Row[]).filter((l) => String(l.journal_entry_id) === String(r.id))));
    });
  }
}

export class KyselyPartyLedgerRepository implements PartyLedgerRepository {
  constructor(private readonly d: Db) {}
  async create(entry: PartyLedgerEntry): Promise<PartyLedgerEntry> {
    await withEffectiveTenant(this.d, entry.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('party_ledger_entries').values({
        id: entry.id, organization_id: entry.organizationId, party_id: entry.partyId,
        journal_entry_id: entry.journalEntryId, direction: entry.direction, amount_rial: entry.amountRial,
        description: entry.description, posted_at: entry.postedAt,
      } as never).execute();
    });
    return entry;
  }
  async listByParty(organizationId: string, partyId: string): Promise<PartyLedgerEntry[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('party_ledger_entries').selectAll()
        .where('party_id', '=', partyId).orderBy('posted_at', 'asc').execute());
    return rows.map((r) => {
      const row = r as Row;
      return {
        id: str(row.id), organizationId: str(row.organization_id), partyId: str(row.party_id),
        journalEntryId: str(row.journal_entry_id), direction: str(row.direction) as PartyLedgerEntry['direction'],
        amountRial: str(row.amount_rial), description: str(row.description), postedAt: iso(row.posted_at),
      };
    });
  }
}

/** پیاده‌سازی مشترک fa_receipts / fa_payments. */
class KyselyCounterpartyRepository<T extends Receipt | Payment> {
  constructor(
    private readonly d: Db,
    private readonly table: 'fa_receipts' | 'fa_payments',
    private readonly type: T['type'],
  ) {}
  async create(item: T): Promise<T> {
    await withEffectiveTenant(this.d, item.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto(this.table).values({
        id: item.id, organization_id: item.organizationId, party_id: item.partyId, amount_rial: item.amountRial,
        method: item.method, cheque_number: item.chequeNumber, cheque_due_date: item.chequeDueDate,
        cheque_status: item.chequeStatus, journal_entry_id: item.journalEntryId,
        posted_at: item.postedAt, created_at: item.createdAt,
      } as never).execute();
    });
    return item;
  }
  async findById(organizationId: string, id: string): Promise<T | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom(this.table).selectAll().where('id', '=', id).executeTakeFirst());
    if (row === undefined) return null;
    return toCounterparty<T>(row as Row, this.type);
  }
  async listByOrganization(organizationId: string): Promise<T[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom(this.table).selectAll().orderBy('created_at', 'asc').execute());
    return rows.map((r) => toCounterparty<T>(r as Row, this.type));
  }
  async updateChequeStatus(id: string, status: ChequeStatus): Promise<void> {
    await withEffectiveTenant(this.d, null, async (trx) => {
      await (trx as unknown as Db).updateTable(this.table).set({ cheque_status: status } as never)
        .where('id', '=', id).execute();
    });
  }
}

export class KyselyFaReceiptRepository extends KyselyCounterpartyRepository<Receipt> implements ReceiptRepository {
  constructor(d: Db) { super(d, 'fa_receipts', 'receipt'); }
}

export class KyselyFaPaymentRepository extends KyselyCounterpartyRepository<Payment> implements PaymentRepository {
  constructor(d: Db) { super(d, 'fa_payments', 'payment'); }
}

export class KyselyFiscalPeriodRepository implements FiscalPeriodRepository {
  constructor(private readonly d: Db) {}
  async create(p: FiscalPeriod): Promise<FiscalPeriod> {
    await withEffectiveTenant(this.d, p.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('fiscal_periods').values({
        id: p.id, organization_id: p.organizationId, fiscal_year: p.fiscalYear, sequence: p.sequence,
        label: p.label, start_date: p.startDate, end_date: p.endDate, status: p.status,
        carry_forward: p.carryForward === null ? null : JSON.stringify(p.carryForward),
        closed_at: p.closedAt, closed_by: p.closedBy, reopen_reason: p.reopenReason,
        reopened_at: p.reopenedAt, reopened_by: p.reopenedBy, created_at: p.createdAt,
      } as never)
        .onConflict((oc) => oc.column('id').doUpdateSet({
          status: p.status,
          carry_forward: p.carryForward === null ? null : JSON.stringify(p.carryForward),
          closed_at: p.closedAt,
          closed_by: p.closedBy,
          reopen_reason: p.reopenReason,
          reopened_at: p.reopenedAt,
          reopened_by: p.reopenedBy,
        } as never))
        .execute();
    });
    return p;
  }
  async findById(organizationId: string, id: string): Promise<FiscalPeriod | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('fiscal_periods').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toPeriod(row as Row);
  }
  async listByOrganization(organizationId: string): Promise<FiscalPeriod[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('fiscal_periods').selectAll().orderBy('sequence', 'asc').execute());
    return rows.map((r) => toPeriod(r as Row));
  }
  async listByYear(organizationId: string, fiscalYear: number): Promise<FiscalPeriod[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('fiscal_periods').selectAll()
        .where('fiscal_year', '=', fiscalYear).orderBy('sequence', 'asc').execute());
    return rows.map((r) => toPeriod(r as Row));
  }
}

export class KyselyReconciliationRepository implements ReconciliationRepository {
  constructor(private readonly d: Db) {}
  async createCount(count: ReconciliationCount): Promise<ReconciliationCount> {
    await withEffectiveTenant(this.d, count.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('reconciliation_counts').values({
        id: count.id, organization_id: count.organizationId, account_id: count.accountId,
        counted_at: count.countedAt, counted_by: count.countedBy, witnessed_by: count.witnessedBy,
        location: count.location, method: count.method, ledger_amount_rial: count.ledgerAmountRial,
        physical_amount_rial: count.physicalAmountRial, difference_rial: count.differenceRial,
        status: count.status, adjustment_id: count.adjustmentId, note: count.note ?? null,
      } as never).execute();
    });
    return count;
  }
  async findCountById(organizationId: string, id: string): Promise<ReconciliationCount | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('reconciliation_counts').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toCount(row as Row);
  }
  async listCountsByOrganization(organizationId: string): Promise<ReconciliationCount[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('reconciliation_counts').selectAll().orderBy('counted_at', 'asc').execute());
    return rows.map((r) => toCount(r as Row));
  }
  async createAdjustment(adjustment: ReconciliationAdjustment): Promise<ReconciliationAdjustment> {
    await withEffectiveTenant(this.d, adjustment.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('reconciliation_adjustments').values({
        id: adjustment.id, organization_id: adjustment.organizationId, count_id: adjustment.countId,
        journal_entry_id: adjustment.journalEntryId, amount_rial: adjustment.amountRial,
        reason: adjustment.reason, approved_by: adjustment.approvedBy, created_at: adjustment.createdAt,
      } as never).execute();
    });
    return adjustment;
  }
  async findAdjustmentByCountId(organizationId: string, countId: string): Promise<ReconciliationAdjustment | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('reconciliation_adjustments').selectAll()
        .where('count_id', '=', countId).executeTakeFirst());
    return row === undefined ? null : toAdjustment(row as Row);
  }
  async listAdjustmentsByOrganization(organizationId: string): Promise<ReconciliationAdjustment[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('reconciliation_adjustments').selectAll().orderBy('created_at', 'asc').execute());
    return rows.map((r) => toAdjustment(r as Row));
  }
}

export class KyselyFaAuditRepository implements AuditRepository {
  constructor(private readonly d: Db) {}
  async append(entry: AuditEntry): Promise<AuditEntry> {
    await withEffectiveTenant(this.d, entry.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('fa_audit_entries').values({
        id: entry.id, organization_id: entry.organizationId, action: entry.action,
        entity_type: entry.entityType, entity_id: entry.entityId, actor_id: entry.actorId,
        occurred_at: entry.occurredAt, details: JSON.stringify(entry.details),
        previous_hash: entry.previousHash, hash: entry.hash,
      } as never).execute();
    });
    return entry;
  }
  async listByOrganization(organizationId: string): Promise<AuditEntry[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('fa_audit_entries').selectAll().orderBy('occurred_at', 'asc').execute());
    return rows.map((r) => toAudit(r as Row));
  }
}

export class KyselyJournalReviewRepository implements JournalReviewRepository {
  constructor(private readonly d: Db) {}
  async create(review: JournalReview): Promise<JournalReview> {
    await withEffectiveTenant(this.d, review.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('journal_reviews').values({
        id: review.id, organization_id: review.organizationId, journal_entry_id: review.journalEntryId,
        reviewer_id: review.reviewerId, decision: review.decision, comment: review.comment,
        reviewed_at: review.reviewedAt, audit_entry_id: review.auditEntryId,
      } as never).execute();
    });
    return review;
  }
  async listByJournalEntry(organizationId: string, journalEntryId: string): Promise<JournalReview[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('journal_reviews').selectAll()
        .where('journal_entry_id', '=', journalEntryId).orderBy('reviewed_at', 'asc').execute());
    return rows.map((r) => toReview(r as Row));
  }
}
