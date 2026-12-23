/**
 * Financial Accounting context — use case «ثبت تسویه‌نامهٔ اتمیک».
 *
 * یک تسویه (نقد/بانک/طلا) در یک تراکنش واحد ثبت می‌کند:
 *  - سند دفتر دوطرفه posted (بدهکار: صندوق/بانک/حساب معین طلا، بستانکار: دریافتنی طرف‌حساب)
 *  - ورودی زیرمجموعهٔ طرف‌حساب برای خط دریافتنی
 *  - در صورت طلا: حرکت ورود فلز (credit) روی حساب فلزی قفل‌شده
 *  - در صورت تحویل کالا: حرکت موجودی روی لات قفل‌شده
 *  - پیام outbox با موضوع `settlement.posted`
 *
 * تکرار همان کلید idempotency نتیجهٔ قبلی را برمی‌گرداند و هیچ سند/حرکت
 * دومی نمی‌سازد؛ خطای هر مرحله کل تراکنش را rollback می‌کند.
 */

import { createJournalEntry, postJournalEntry } from '../domain/journal-entry.js';
import { createPartyLedgerEntry } from '../domain/party-subledger.js';
import { createSettlement } from '../domain/settlement.js';
import type { Settlement, SettlementMethod } from '../domain/settlement.js';
import { FinancialError, AccountNotFoundError } from '../domain/errors.js';
import { parseAmountRial } from '../domain/amount.js';
import { createMovement } from '../../gold-ledger/domain/movement.js';
import { createStockMovement } from '../../inventory/domain/stock-movement.js';
import { createOutboxMessage } from '../../outbox/domain/outbox-message.js';
import type { AtomicPostingExecutor } from '../../shared/infrastructure/atomic-posting.js';
import type { AccountRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case ثبت تسویه. */
export interface PostSettlementDeps {
  atomicPosting: AtomicPostingExecutor;
  accountRepository: AccountRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** حرکت موجودی اختیاری همراه تسویه (تحویل/برگشت کالا). */
export interface SettlementStockInput {
  lotId: string;
  locationId: string;
  weightG: string;
  direction: 'in' | 'out';
}

/** ورودی use case ثبت تسویه. */
export interface PostSettlementInput {
  organizationId: string;
  number: string;
  partyId: string;
  date?: Date;
  method: SettlementMethod;
  amountRial: string;
  description?: string;
  postedBy: string;
  idempotencyKey?: string;
  /** حساب بدهکار برای روش طلا (یا override برای نقد/بانک). */
  debitAccountId?: string;
  /** جزئیات طلا (برای method=gold الزامی). */
  goldAccountId?: string;
  goldWeightG?: string;
  goldFineness?: number;
  /** حرکت موجودی اختیاری. */
  stock?: SettlementStockInput;
}

/** نتیجهٔ ثبت تسویه. */
export interface PostSettlementResult {
  settlement: Settlement;
  journalEntryId: string;
  metalMovementId: string | null;
  stockMovementId: string | null;
  replayed: boolean;
}

const DEFAULT_DEBIT_CODES: Record<'cash' | 'bank', string> = { cash: '1000', bank: '1100' };
const RECEIVABLE_CODE = '1200';

/** ثبت اتمیک تسویه‌نامه با idempotency. */
export async function postSettlementUseCase(
  deps: PostSettlementDeps,
  input: PostSettlementInput,
): Promise<PostSettlementResult> {
  const amount = parseAmountRial(input.amountRial);
  if (amount <= 0n) {
    throw new FinancialError('INVALID_SETTLEMENT_AMOUNT', 'مبلغ تسویه‌نامه باید بزرگ‌تر از صفر باشد.');
  }
  if (input.method === 'gold') {
    if (
      input.goldAccountId === undefined ||
      input.goldWeightG === undefined ||
      input.goldFineness === undefined
    ) {
      throw new FinancialError(
        'GOLD_SETTLEMENT_DETAILS_REQUIRED',
        'تسویه با طلا نیازمند goldAccountId، goldWeightG و goldFineness است.',
      );
    }
  }
  const idempotencyKey = input.idempotencyKey ?? `settlement:${input.number}`;

  const outcome = await deps.atomicPosting.execute<Omit<PostSettlementResult, 'replayed'>>({
    organizationId: input.organizationId,
    idempotencyKey,
    kind: 'settlement',
    run: async (writers) => {
      const now = deps.clock.now();
      const settlementId = deps.idGenerator.generate();
      const date = input.date ?? now;

      // حساب‌ها (خارج از تراکنش اتمیک فقط خوانده می‌شوند؛ نوشتن‌ها همه روی trx است).
      let debitAccountId = input.debitAccountId;
      if (debitAccountId === undefined) {
        const code = input.method === 'gold' ? undefined : DEFAULT_DEBIT_CODES[input.method];
        if (code === undefined) {
          throw new FinancialError(
            'GOLD_ACCOUNT_REQUIRED',
            'برای تسویه با طلا حساب بدهکار (debitAccountId) الزامی است.',
          );
        }
        const debitAccount = await deps.accountRepository.findByCode(input.organizationId, code);
        if (debitAccount === null) throw new AccountNotFoundError(code);
        if (!debitAccount.isActive) {
          throw new FinancialError('ACCOUNT_NOT_ACTIVE', `حساب «${code}» غیرفعال است.`);
        }
        debitAccountId = debitAccount.id;
      } else {
        const debitAccount = await deps.accountRepository.findById(input.organizationId, debitAccountId);
        if (debitAccount === null) throw new AccountNotFoundError(debitAccountId);
        if (!debitAccount.isActive) {
          throw new FinancialError('ACCOUNT_NOT_ACTIVE', `حساب «${debitAccount.code}» غیرفعال است.`);
        }
      }
      const receivable = await deps.accountRepository.findByCode(input.organizationId, RECEIVABLE_CODE);
      if (receivable === null) throw new AccountNotFoundError(RECEIVABLE_CODE);
      if (!receivable.isActive) {
        throw new FinancialError('ACCOUNT_NOT_ACTIVE', `حساب «${RECEIVABLE_CODE}» غیرفعال است.`);
      }

      const description =
        input.description !== undefined && input.description.trim().length > 0
          ? input.description.trim()
          : `تسویه‌نامه ${input.number} طرف‌حساب ${input.partyId}`;

      const draft = createJournalEntry({
        id: deps.idGenerator.generate(),
        organizationId: input.organizationId,
        number: `S-${input.number}`,
        date: date.toISOString(),
        description,
        lines: [
          {
            accountId: debitAccountId,
            direction: 'debit',
            amountRial: input.amountRial,
            description,
          },
          {
            accountId: receivable.id,
            direction: 'credit',
            amountRial: input.amountRial,
            description,
            partyId: input.partyId,
          },
        ],
      });
      const posted = postJournalEntry(draft, now, input.postedBy);
      await writers.insertJournalEntry(posted);

      await writers.insertPartyLedgerEntry(
        createPartyLedgerEntry({
          id: deps.idGenerator.generate(),
          organizationId: input.organizationId,
          partyId: input.partyId,
          journalEntryId: posted.id,
          direction: 'credit',
          amountRial: input.amountRial,
          description,
          postedAt: posted.postedAt ?? now.toISOString(),
        }),
      );

      let metalMovementId: string | null = null;
      if (input.method === 'gold') {
        const accountId = input.goldAccountId as string;
        const found = await writers.lockMetalAccount(accountId);
        if (!found) {
          throw new FinancialError('METAL_ACCOUNT_NOT_FOUND', `حساب فلزی ${accountId} یافت نشد.`);
        }
        const movement = createMovement({
          id: deps.idGenerator.generate(),
          organizationId: input.organizationId,
          accountId,
          direction: 'credit',
          weightG: input.goldWeightG as string,
          fineness: input.goldFineness as number,
          reason: 'purchase',
          referenceType: 'invoice',
          referenceId: settlementId,
          postedAt: now,
          postedBy: input.postedBy,
          createdAt: now,
        });
        await writers.appendMetalMovement(movement);
        metalMovementId = movement.id;
      }

      let stockMovementId: string | null = null;
      if (input.stock !== undefined) {
        const lotFound = await writers.lockLot(input.stock.lotId);
        if (!lotFound) {
          throw new FinancialError('LOT_NOT_FOUND', `لات موجودی ${input.stock.lotId} یافت نشد.`);
        }
        const stockMovement = createStockMovement({
          id: deps.idGenerator.generate(),
          organizationId: input.organizationId,
          lotId: input.stock.lotId,
          locationId: input.stock.locationId,
          direction: input.stock.direction,
          weightG: input.stock.weightG,
          reason: input.stock.direction === 'in' ? 'return' : 'issue',
          referenceType: 'manual',
          referenceId: settlementId,
          postedAt: now,
          postedBy: input.postedBy,
        });
        await writers.appendStockMovement(stockMovement);
        stockMovementId = stockMovement.id;
      }

      const settlement = createSettlement({
        id: settlementId,
        organizationId: input.organizationId,
        number: input.number,
        partyId: input.partyId,
        date: date.toISOString(),
        method: input.method,
        amountRial: input.amountRial,
        description,
        journalEntryId: posted.id,
        metalMovementId,
        stockMovementId,
        postedBy: input.postedBy,
        createdAt: now.toISOString(),
      });
      await writers.insertSettlement(settlement);

      await writers.enqueueOutbox(
        createOutboxMessage({
          id: deps.idGenerator.generate(),
          organizationId: input.organizationId,
          topic: 'settlement.posted',
          eventType: 'settlement.posted',
          schemaVersion: 1,
          payload: {
            settlementId,
            organizationId: input.organizationId,
            partyId: input.partyId,
            number: settlement.number,
            method: settlement.method,
            amountRial: settlement.amountRial,
            journalEntryId: posted.id,
            metalMovementId,
            stockMovementId,
          },
          occurredAt: now,
          actorId: input.postedBy,
          correlationId: settlementId,
          aggregateVersion: 1,
          availableAt: now,
          createdAt: now,
        }),
      );

      return {
        settlement,
        journalEntryId: posted.id,
        metalMovementId,
        stockMovementId,
      };
    },
  });

  return { ...outcome.result, replayed: outcome.replayed };
}
