/**
 * Keifi context — use case «ثبت تحویل».
 *
 * تحویل تا زمان تأیید طرف مقابل، موجودی را تغییر نمی‌دهد؛ در صورت تأیید،
 * اختلاف عیار/وزن به‌عنوان status مستقل (disputed) ثبت می‌شود.
 */

import {
  createDelivery,
  confirmDelivery,
  applyDeliveryToTrade,
  DeliveryStatus,
  type Delivery,
} from '../domain/delivery.js';
import { TradeStatus, canTransitionTrade } from '../domain/trade.js';
import {
  isValidWeightG,
  isValidFineness,
} from '../domain/trade.js';
import {
  TradeNotFoundError,
  DeliveryCounterpartyRequiredError,
  InvalidWeightError,
  InvalidFinenessError,
  InvalidTradeTransitionError,
} from '../domain/errors.js';
import type {
  DeliveryRepository,
  TradeRepository,
  Clock,
  IdGenerator,
} from './ports.js';

/** وابستگی‌های use case. */
export interface CreateDeliveryDeps {
  deliveryRepository: DeliveryRepository;
  tradeRepository: TradeRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ثبت تحویل. */
export interface CreateDeliveryInput {
  organizationId: string;
  tradeId: string;
  weightG: string;
  fineness: number;
  deliveredByUserId: string;
}

/** ورودی use case تأیید تحویل. */
export interface ConfirmDeliveryInput {
  /** برای اعمال RLS سازمانی روی خواندن تحویل و معامله. */
  organizationId?: string;
  deliveryId: string;
  confirmedByUserId: string;
}

/** خروجی use case. */
export interface DeliveryOutput {
  delivery: Delivery;
  tradeStatus: TradeStatus;
}

/** اجرای use case ثبت تحویل (بدون تغییر موجودی). */
export async function createDeliveryUseCase(
  deps: CreateDeliveryDeps,
  input: CreateDeliveryInput,
): Promise<DeliveryOutput> {
  if (!isValidWeightG(input.weightG)) {
    throw new InvalidWeightError(input.weightG);
  }
  if (!isValidFineness(input.fineness)) {
    throw new InvalidFinenessError(input.fineness);
  }

  const trade = await deps.tradeRepository.findById(input.tradeId, input.organizationId);
  if (!trade || trade.organizationId !== input.organizationId) {
    throw new TradeNotFoundError(input.tradeId);
  }

  const delivery = createDelivery({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    tradeId: input.tradeId,
    weightG: input.weightG,
    fineness: input.fineness,
    deliveredByUserId: input.deliveredByUserId,
    createdAt: deps.clock.now(),
  });

  await deps.deliveryRepository.create(delivery);
  return { delivery, tradeStatus: trade.status };
}

/** اجرای use case تأیید تحویل توسط طرف مقابل. */
export async function confirmDeliveryUseCase(
  deps: CreateDeliveryDeps,
  input: ConfirmDeliveryInput,
): Promise<DeliveryOutput> {
  const delivery = await deps.deliveryRepository.findById(input.deliveryId, input.organizationId);
  if (!delivery) {
    throw new TradeNotFoundError(input.deliveryId);
  }

  const trade = await deps.tradeRepository.findById(delivery.tradeId, input.organizationId ?? delivery.organizationId);
  if (!trade) {
    throw new TradeNotFoundError(delivery.tradeId);
  }

  if (delivery.status === DeliveryStatus.Confirmed) {
    return { delivery, tradeStatus: trade.status };
  }

  if (input.confirmedByUserId === delivery.deliveredByUserId) {
    throw new DeliveryCounterpartyRequiredError();
  }

  const confirmed = confirmDelivery(delivery, input.confirmedByUserId);
  await deps.deliveryRepository.update(confirmed);

  const nextTrade = applyDeliveryToTrade(trade, confirmed);
  if (!canTransitionTrade(trade.status, nextTrade.status)) {
    throw new InvalidTradeTransitionError(trade.status, nextTrade.status);
  }
  await deps.tradeRepository.update(nextTrade);

  return { delivery: confirmed, tradeStatus: nextTrade.status };
}
