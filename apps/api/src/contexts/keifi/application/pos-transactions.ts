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
  multiplyMoney,
  PosTransactionType,
  sumMoney,
  type PosTransaction,
} from '../domain/pos.js';
import { TradeStatus } from '../domain/trade.js';
import {
  InvalidMoneyError,
  InvalidRateError,
  InvalidReferenceDocumentError,
  PosTotalMismatchError,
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

/** یکسان‌سازی مبلغ decimal برای مقایسه رشته‌ای (حذف صفرهای انتهایی اعشار). */
function normalizeMoney(value: string): string {
  const [intPart, fracPart = ''] = value.split('.');
  return `${intPart}.${(fracPart + '00').slice(0, 2)}`;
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

  // فروش/مرجوعی باید دست‌کم یک قلم معتبر داشته باشد و مبلغ کل اعلام‌شده باید
  // دقیقاً برابر جمع «مبلغ واحد × تعداد» اقلام باشد؛ مبلغ از سمت سرور بازمحاسبه
  // می‌شود تا کلاینت نتواند total_amount را دستکاری کند.
  if (input.type === PosTransactionType.Sale || input.type === PosTransactionType.Return) {
    if (input.items.length === 0) {
      throw new InvalidMoneyError('items', 'اقلام تراکنش نباید خالی باشد.');
    }
    for (const item of input.items) {
      if (!isValidMoney(item.unitAmount)) {
        throw new InvalidMoneyError('items.unitAmount', item.unitAmount);
      }
      if (!Number.isInteger(item.quantity) || item.quantity < 1) {
        throw new InvalidMoneyError('items.quantity', String(item.quantity));
      }
      if (!/^\d+(\.\d{1,4})?$/.test(item.weightG) || Number(item.weightG) <= 0) {
        throw new InvalidMoneyError('items.weightG', item.weightG);
      }
      if (!Number.isInteger(item.fineness) || item.fineness < 1 || item.fineness > 1000) {
        throw new InvalidMoneyError('items.fineness', String(item.fineness));
      }
    }
    const expected = sumMoney(input.items.map((item) => multiplyMoney(item.unitAmount, item.quantity)));
    if (expected !== normalizeMoney(input.totalAmount)) {
      throw new PosTotalMismatchError(expected, input.totalAmount);
    }
  }

  // تبدیل (conversion) به سند اصلی تأییدشده نیاز دارد؛ تغییر موجودی فقط با
  // delivery تأییدشده مجاز است.
  if (input.type === PosTransactionType.Conversion) {
    if (!input.referenceDocumentId) {
      throw new InvalidReferenceDocumentError('-');
    }
    const trade = await deps.tradeRepository.findById(input.referenceDocumentId, input.organizationId);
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
  organizationId?: string,
): Promise<PosTransaction> {
  const transaction = await deps.posTransactionRepository.findById(id, organizationId);
  if (!transaction) {
    throw new TradeNotFoundError(id);
  }
  return transaction;
}
