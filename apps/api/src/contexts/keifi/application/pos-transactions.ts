/**
 * Keifi context — use case «تراکنش POS» (فروش/مرجوعی/تبدیل).
 *
 * محاسبات پولی با decimal دقیق (رشته) انجام می‌شود، نرخ در لحظه تراکنش
 * snapshot می‌شود و هر تراکنش تبدیل به سند اصلی (معامله تأییدشده) reference
 * دارد؛ تغییر موجودی فقط با سند تأییدشده مجاز است.
 */

import {
  createPosTransaction,
  isValidMoney,
  isValidRate,
  PosTransactionType,
  type PosTransaction,
} from '../domain/pos.js';
import { TradeStatus } from '../domain/trade.js';
import {
  InvalidMoneyError,
  InvalidRateError,
  InvalidReferenceDocumentError,
  TradeNotFoundError,
} from '../domain/errors.js';
import type { PosTransactionRepository, TradeRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case. */
export interface PosTransactionDeps {
  posTransactionRepository: PosTransactionRepository;
  tradeRepository: TradeRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case. */
export interface CreatePosTransactionInput {
  organizationId: string;
  type: PosTransactionType;
  totalAmount: string;
  rateSnapshot: string;
  referenceDocumentId?: string | null;
  items: readonly {
    skuId: string;
    weightG: string;
    fineness: number;
    quantity: number;
    unitAmount: string;
  }[];
  createdByUserId: string;
}

/** خروجی use case. */
export interface PosTransactionOutput {
  transaction: PosTransaction;
}

/** اجرای use case ثبت تراکنش POS. */
export async function createPosTransactionUseCase(
  deps: PosTransactionDeps,
  input: CreatePosTransactionInput,
): Promise<PosTransactionOutput> {
  if (!isValidMoney(input.totalAmount)) {
    throw new InvalidMoneyError('totalAmount', input.totalAmount);
  }
  if (!isValidRate(input.rateSnapshot)) {
    throw new InvalidRateError(input.rateSnapshot);
  }

  // تبدیل (conversion) به سند اصلی تأییدشده نیاز دارد؛ تغییر موجودی فقط با
  // delivery تأییدشده مجاز است.
  if (input.type === PosTransactionType.Conversion) {
    if (!input.referenceDocumentId) {
      throw new InvalidReferenceDocumentError('-');
    }
    const trade = await deps.tradeRepository.findById(input.referenceDocumentId);
    if (!trade || trade.organizationId !== input.organizationId) {
      throw new TradeNotFoundError(input.referenceDocumentId);
    }
    if (trade.status !== TradeStatus.Confirmed) {
      throw new InvalidReferenceDocumentError(input.referenceDocumentId);
    }
  }

  const transaction = createPosTransaction({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    type: input.type,
    totalAmount: input.totalAmount,
    rateSnapshot: input.rateSnapshot,
    referenceDocumentId: input.referenceDocumentId ?? null,
    items: input.items,
    createdByUserId: input.createdByUserId,
    createdAt: deps.clock.now(),
  });

  await deps.posTransactionRepository.create(transaction);
  return { transaction };
}

/** خواندن یک تراکنش POS. */
export async function getPosTransactionUseCase(
  deps: PosTransactionDeps,
  id: string,
): Promise<PosTransaction> {
  const transaction = await deps.posTransactionRepository.findById(id);
  if (!transaction) {
    throw new TradeNotFoundError(id);
  }
  return transaction;
}
