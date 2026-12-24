/**
 * @jip/api — واحد کار اتمیک بین‌دامنه‌ای (atomic cross-context posting).
 *
 * یک ثبت که چند context را همزمان تغییر می‌دهد (سند حسابداری + زیرمجموعهٔ
 * طرف‌حساب + دفتر کل طلا + حرکت موجودی + پیام outbox) باید یا کاملاً انجام
 * شود یا هیچ‌کدام. این ماژول یک تراکنش واحد باز می‌کند و روی ردیف
 * `atomic_postings` با `SELECT ... FOR UPDATE` قفل می‌گیرد:
 *
 *  - کلید idempotency یکتا در سازمان است؛ درخواست تکراری/هم‌زمان پس از
 *    انتظار روی قفل، نتیجهٔ ذخیره‌شده را بدون اجرای دوباره برمی‌گرداند.
 *  - اگر هر نوشتنی (مثلاً حرکت فلز نامعتبر) خطا بدهد، کل تراکنش rollback
 *    می‌شود: نه سندی می‌ماند، نه حرکتی، نه پیامی و نه ردیف قفل.
 *
 * نسخهٔ in-memory برای تست‌ها/حالت بدون دیتابیس همان قرارداد را با بافر
 * کردن نوشتن‌ها و commit در پایان شبیه‌سازی می‌کند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withTenant } from '@jip/database';
import type { JournalEntry } from '../../financial-accounting/domain/journal-entry.js';
import type { PartyLedgerEntry } from '../../financial-accounting/domain/party-subledger.js';
import type { Settlement } from '../../financial-accounting/domain/settlement.js';
import type { MetalMovement } from '../../gold-ledger/domain/movement.js';
import type { StockMovement } from '../../inventory/domain/stock-movement.js';
import type { OutboxMessage } from '../../outbox/domain/outbox-message.js';

/** نویسنده‌های مجاز داخل تراکنش اتمیک (همه روی همان trx). */
export interface PostingWriters {
  /** قفل ردیف حساب فلزی با FOR UPDATE؛ false یعنی حساب وجود ندارد. */
  lockMetalAccount(accountId: string): Promise<boolean>;
  /** قفل ردیف لات موجودی با FOR UPDATE؛ false یعنی لات وجود ندارد. */
  lockLot(lotId: string): Promise<boolean>;
  insertJournalEntry(entry: JournalEntry): Promise<void>;
  insertPartyLedgerEntry(entry: PartyLedgerEntry): Promise<void>;
  appendMetalMovement(movement: MetalMovement): Promise<void>;
  appendStockMovement(movement: StockMovement): Promise<void>;
  insertSettlement(settlement: Settlement): Promise<void>;
  enqueueOutbox(message: OutboxMessage): Promise<void>;
}

/** درخواست اجرای یک ثبت اتمیک. */
export interface AtomicPostingRequest<T> {
  organizationId: string;
  idempotencyKey: string;
  kind: string;
  run: (writers: PostingWriters) => Promise<T>;
}

/** نتیجهٔ اجرای اتمیک: مقدار نتیجه + آیا replay درخواست تکراری بود. */
export interface AtomicPostingOutcome<T> {
  result: T;
  replayed: boolean;
}

/** قرارداد اجراکنندهٔ ثبت اتمیک. */
export interface AtomicPostingExecutor {
  execute<T>(request: AtomicPostingRequest<T>): Promise<AtomicPostingOutcome<T>>;
}

/** خطای تلاش هم‌زمان روی ردیف قفل که هنوز کامل نشده (نباید رخ دهد؛ محافظ). */
export class AtomicPostingInProgressError extends Error {
  readonly code = 'ATOMIC_POSTING_IN_PROGRESS';
  constructor(key: string) {
    super(`ثبت اتمیک با کلید «${key}» هنوز کامل نشده است؛ دوباره تلاش کنید.`);
    this.name = 'AtomicPostingInProgressError';
  }
}

function createPgWriters(trx: Kysely<Database>): PostingWriters {
  return {
    async lockMetalAccount(accountId: string): Promise<boolean> {
      const result = await sql<{ id: string }>`
        select id from metal_accounts where id = ${accountId}::uuid for update
      `.execute(trx);
      return result.rows.length > 0;
    },

    async lockLot(lotId: string): Promise<boolean> {
      const result = await sql<{ id: string }>`
        select id from lots where id = ${lotId}::uuid for update
      `.execute(trx);
      return result.rows.length > 0;
    },

    async insertJournalEntry(entry: JournalEntry): Promise<void> {
      await trx
        .insertInto('journal_entries')
        .values({
          id: entry.id,
          organization_id: entry.organizationId,
          number: entry.number,
          date: entry.date,
          description: entry.description,
          status: entry.status,
          reversal_of_id: entry.reversalOfId,
          posted_at: entry.postedAt,
          posted_by: entry.postedBy,
          created_at: entry.createdAt,
        } as never)
        .execute();
      if (entry.lines.length > 0) {
        await trx
          .insertInto('journal_lines')
          .values(
            entry.lines.map((line) => ({
              id: crypto.randomUUID(),
              journal_entry_id: entry.id,
              account_id: line.accountId,
              direction: line.direction,
              amount_rial: line.amountRial,
              description: line.description,
              party_id: line.partyId ?? null,
            })) as never,
          )
          .execute();
      }
    },

    async insertPartyLedgerEntry(entry: PartyLedgerEntry): Promise<void> {
      await trx
        .insertInto('party_ledger_entries')
        .values({
          id: entry.id,
          organization_id: entry.organizationId,
          party_id: entry.partyId,
          journal_entry_id: entry.journalEntryId,
          direction: entry.direction,
          amount_rial: entry.amountRial,
          description: entry.description,
          posted_at: entry.postedAt,
        } as never)
        .execute();
    },

    async appendMetalMovement(movement: MetalMovement): Promise<void> {
      await trx
        .insertInto('metal_movements')
        .values({
          id: movement.id,
          organization_id: movement.organizationId,
          account_id: movement.accountId,
          direction: movement.direction,
          weight_g: movement.weightG,
          fineness: movement.fineness,
          fine_gold_equivalent_g: movement.fineGoldEquivalentG,
          reason: movement.reason,
          reference_type: movement.referenceType,
          reference_id: movement.referenceId,
          idempotency_key: movement.idempotencyKey,
          reversal_of_id: movement.reversalOfId,
          posted_at: movement.postedAt,
          posted_by: movement.postedBy,
          created_at: movement.createdAt,
        } as never)
        .execute();
    },

    async appendStockMovement(movement: StockMovement): Promise<void> {
      await trx
        .insertInto('stock_movements')
        .values({
          id: movement.id,
          organization_id: movement.organizationId,
          lot_id: movement.lotId,
          location_id: movement.locationId,
          direction: movement.direction,
          weight_g: movement.weightG,
          reason: movement.reason,
          reference_type: movement.referenceType,
          reference_id: movement.referenceId,
          reversal_of_id: movement.reversalOfId,
          posted_at: movement.postedAt,
          posted_by: movement.postedBy,
          created_at: movement.createdAt,
        } as never)
        .execute();
    },

    async insertSettlement(settlement: Settlement): Promise<void> {
      await trx
        .insertInto('settlements')
        .values({
          id: settlement.id,
          organization_id: settlement.organizationId,
          number: settlement.number,
          party_id: settlement.partyId,
          date: settlement.date,
          method: settlement.method,
          amount_rial: settlement.amountRial,
          description: settlement.description,
          journal_entry_id: settlement.journalEntryId,
          metal_movement_id: settlement.metalMovementId,
          stock_movement_id: settlement.stockMovementId,
          posted_by: settlement.postedBy,
          created_at: settlement.createdAt,
        } as never)
        .execute();
    },

    async enqueueOutbox(message: OutboxMessage): Promise<void> {
      await trx
        .insertInto('outbox_messages')
        .values({
          id: message.id,
          organization_id: message.organizationId,
          topic: message.topic,
          event_type: message.eventType,
          schema_version: message.schemaVersion,
          payload: message.payload,
          occurred_at: message.occurredAt,
          actor_id: message.actorId,
          correlation_id: message.correlationId,
          causation_id: message.causationId,
          aggregate_version: message.aggregateVersion,
          status: message.status,
          attempts: message.attempts,
          available_at: message.availableAt,
          processed_at: message.processedAt,
          created_at: message.createdAt,
        } as never)
        .execute();
    },
  };
}

/** اجراکنندهٔ اتمیک روی PostgreSQL (یک تراکنش + قفل ردیف idempotency). */
export function createPgAtomicPostingExecutor(db: Kysely<Database>): AtomicPostingExecutor {
  return {
    async execute<T>(request: AtomicPostingRequest<T>): Promise<AtomicPostingOutcome<T>> {
      return withTenant(db, request.organizationId, async (trx) => {
        await sql`
          insert into atomic_postings (id, organization_id, idempotency_key, kind, status)
          values (${crypto.randomUUID()}::uuid, ${request.organizationId}::uuid, ${request.idempotencyKey}, ${request.kind}, 'in_progress')
          on conflict (organization_id, idempotency_key) do nothing
        `.execute(trx);

        const locked = await sql<{ id: string; status: string; result: unknown }>`
          select id, status, result from atomic_postings
          where organization_id = ${request.organizationId}::uuid
            and idempotency_key = ${request.idempotencyKey}
          for update
        `.execute(trx);

        const row = locked.rows[0];
        if (row === undefined) {
          throw new AtomicPostingInProgressError(request.idempotencyKey);
        }
        if (row.status === 'completed') {
          return { result: row.result as T, replayed: true };
        }

        const result = await request.run(createPgWriters(trx));

        await sql`
          update atomic_postings
          set status = 'completed', result = ${JSON.stringify(result)}::jsonb, completed_at = now()
          where id = ${row.id}::uuid
        `.execute(trx);

        return { result, replayed: false };
      });
    },
  };
}

/** مقصد commit نوشتن‌های بافر‌شدهٔ نسخهٔ in-memory. */
export interface InMemoryAtomicPostingTarget {
  insertJournalEntry(entry: JournalEntry): Promise<void>;
  insertPartyLedgerEntry(entry: PartyLedgerEntry): Promise<void>;
  appendMetalMovement(movement: MetalMovement): Promise<void>;
  appendStockMovement(movement: StockMovement): Promise<void>;
  insertSettlement(settlement: Settlement): Promise<void>;
  enqueueOutbox(message: OutboxMessage): Promise<void>;
}

/**
 * اجراکنندهٔ in-memory: نوشتن‌ها تا پایان موفق `run` بافر می‌شوند؛ هر خطا
 * یعنی هیچ‌کدام از بافرها commit نمی‌شود (شبیه rollback). نتیجهٔ کامل‌شده
 * بر اساس سازمان+کلید نگه داشته می‌شود تا replay idempotent باشد.
 */
export class InMemoryAtomicPostingExecutor implements AtomicPostingExecutor {
  private readonly completed = new Map<string, unknown>();

  constructor(private readonly target: InMemoryAtomicPostingTarget) {}

  async execute<T>(request: AtomicPostingRequest<T>): Promise<AtomicPostingOutcome<T>> {
    const mapKey = `${request.organizationId}|${request.idempotencyKey}`;
    if (this.completed.has(mapKey)) {
      return { result: this.completed.get(mapKey) as T, replayed: true };
    }

    const buffer: {
      journalEntries: JournalEntry[];
      partyLedgerEntries: PartyLedgerEntry[];
      metalMovements: MetalMovement[];
      stockMovements: StockMovement[];
      settlements: Settlement[];
      outboxMessages: OutboxMessage[];
    } = {
      journalEntries: [],
      partyLedgerEntries: [],
      metalMovements: [],
      stockMovements: [],
      settlements: [],
      outboxMessages: [],
    };

    const writers: PostingWriters = {
      async lockMetalAccount(): Promise<boolean> {
        return true;
      },
      async lockLot(): Promise<boolean> {
        return true;
      },
      async insertJournalEntry(entry) {
        buffer.journalEntries.push(entry);
      },
      async insertPartyLedgerEntry(entry) {
        buffer.partyLedgerEntries.push(entry);
      },
      async appendMetalMovement(movement) {
        buffer.metalMovements.push(movement);
      },
      async appendStockMovement(movement) {
        buffer.stockMovements.push(movement);
      },
      async insertSettlement(settlement) {
        buffer.settlements.push(settlement);
      },
      async enqueueOutbox(message) {
        buffer.outboxMessages.push(message);
      },
    };

    const result = await request.run(writers);

    for (const entry of buffer.journalEntries) await this.target.insertJournalEntry(entry);
    for (const entry of buffer.partyLedgerEntries) await this.target.insertPartyLedgerEntry(entry);
    for (const movement of buffer.metalMovements) await this.target.appendMetalMovement(movement);
    for (const movement of buffer.stockMovements) await this.target.appendStockMovement(movement);
    for (const settlement of buffer.settlements) await this.target.insertSettlement(settlement);
    for (const message of buffer.outboxMessages) await this.target.enqueueOutbox(message);

    this.completed.set(mapKey, result);
    return { result, replayed: false };
  }
}
