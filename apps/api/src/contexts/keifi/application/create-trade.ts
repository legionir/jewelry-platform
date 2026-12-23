/**
 * Keifi context — use case «ایجاد معامله».
 */

import {
  createTrade,
  isValidWeightG,
  isValidFineness,
  type Trade,
} from '../domain/trade.js';
import {
  InvalidWeightError,
  InvalidFinenessError,
  TemplateInactiveError,
  TradeTemplateNotFoundError,
} from '../domain/errors.js';
import type { TradeRepository, TradeTemplateRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case. */
export interface CreateTradeDeps {
  tradeRepository: TradeRepository;
  templateRepository: TradeTemplateRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case. */
export interface CreateTradeInput {
  organizationId: string;
  templateId: string;
  title: string;
  declaredWeightG: string;
  declaredFineness: number;
  createdByUserId: string;
  counterpartyUserId?: string | null;
}

/** خروجی use case. */
export interface CreateTradeOutput {
  trade: Trade;
}

/** اجرای use case ایجاد معامله. */
export async function createTradeUseCase(
  deps: CreateTradeDeps,
  input: CreateTradeInput,
): Promise<CreateTradeOutput> {
  if (!isValidWeightG(input.declaredWeightG)) {
    throw new InvalidWeightError(input.declaredWeightG);
  }
  if (!isValidFineness(input.declaredFineness)) {
    throw new InvalidFinenessError(input.declaredFineness);
  }

  const template = await deps.templateRepository.findById(input.templateId, input.organizationId);
  if (!template || template.organizationId !== input.organizationId) {
    throw new TradeTemplateNotFoundError(input.templateId);
  }
  if (!template.active) {
    throw new TemplateInactiveError(template.code);
  }

  const trade = createTrade({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    templateId: input.templateId,
    title: input.title,
    declaredWeightG: input.declaredWeightG,
    declaredFineness: input.declaredFineness,
    createdByUserId: input.createdByUserId,
    counterpartyUserId: input.counterpartyUserId ?? null,
    createdAt: deps.clock.now(),
  });

  await deps.tradeRepository.create(trade);
  return { trade };
}
