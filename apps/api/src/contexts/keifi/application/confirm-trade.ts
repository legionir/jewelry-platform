/**
 * Keifi context — use case «تأیید معامله».
 *
 * تأیید معامله فقط توسط طرف مقابل و پس از وضعیت delivered/disputed مجاز است.
 */

import { TradeStatus, canTransitionTrade, type Trade } from '../domain/trade.js';
import {
  TradeNotFoundError,
  TradeNotConfirmableError,
  TradeCounterpartyRequiredError,
  InvalidTradeTransitionError,
} from '../domain/errors.js';
import type { TradeRepository } from './ports.js';

/** وابستگی‌های use case. */
export interface ConfirmTradeDeps {
  tradeRepository: TradeRepository;
}

/** ورودی use case. */
export interface ConfirmTradeInput {
  /** برای اعمال RLS سازمانی روی خواندن معامله (اختیاری برای سازگاری). */
  organizationId?: string;
  tradeId: string;
  confirmedByUserId: string;
}

/** خروجی use case. */
export interface ConfirmTradeOutput {
  trade: Trade;
}

/** اجرای use case تأیید معامله. */
export async function confirmTradeUseCase(
  deps: ConfirmTradeDeps,
  input: ConfirmTradeInput,
): Promise<ConfirmTradeOutput> {
  const trade = await deps.tradeRepository.findById(input.tradeId, input.organizationId);
  if (!trade) {
    throw new TradeNotFoundError(input.tradeId);
  }

  if (trade.status !== TradeStatus.Delivered && trade.status !== TradeStatus.Disputed) {
    throw new TradeNotConfirmableError(trade.status);
  }

  if (input.confirmedByUserId === trade.createdByUserId) {
    throw new TradeCounterpartyRequiredError();
  }

  if (!canTransitionTrade(trade.status, TradeStatus.Confirmed)) {
    throw new InvalidTradeTransitionError(trade.status, TradeStatus.Confirmed);
  }

  const confirmed: Trade = { ...trade, status: TradeStatus.Confirmed, updatedAt: new Date() };
  await deps.tradeRepository.update(confirmed);
  return { trade: confirmed };
}
