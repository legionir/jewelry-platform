/**
 * Keifi context — use case «سفارش تعمیر/سفارشی».
 */

import {
  createRepairOrder,
  transitionRepairOrder,
  type RepairOrder,
  type RepairOrderStatus,
} from '../domain/repair.js';
import { isValidWeightG, isValidFineness } from '../domain/trade.js';
import {
  InvalidWeightError,
  InvalidFinenessError,
  InvalidMoneyError,
  RepairOrderNotFoundError,
  InvalidRepairTransitionError,
} from '../domain/errors.js';
import { isValidMoney } from '../domain/pos.js';
import type { RepairOrderRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case. */
export interface RepairOrderDeps {
  repairOrderRepository: RepairOrderRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ثبت سفارش. */
export interface CreateRepairOrderInput {
  organizationId: string;
  kind: 'repair' | 'custom';
  title: string;
  description: string;
  weightG: string;
  fineness: number;
  estimatedCost: string;
  customerId: string;
}

/** ورودی use case انتقال وضعیت. */
export interface TransitionRepairOrderInput {
  /** برای اعمال RLS سازمانی روی خواندن سفارش. */
  organizationId?: string;
  orderId: string;
  to: RepairOrderStatus;
}

/** خروجی use case. */
export interface RepairOrderOutput {
  order: RepairOrder;
}

/** اجرای use case ثبت سفارش تعمیر/سفارشی. */
export async function createRepairOrderUseCase(
  deps: RepairOrderDeps,
  input: CreateRepairOrderInput,
): Promise<RepairOrderOutput> {
  if (!isValidWeightG(input.weightG)) {
    throw new InvalidWeightError(input.weightG);
  }
  if (!isValidFineness(input.fineness)) {
    throw new InvalidFinenessError(input.fineness);
  }
  if (!isValidMoney(input.estimatedCost)) {
    throw new InvalidMoneyError('estimatedCost', input.estimatedCost);
  }

  const order = createRepairOrder({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    kind: input.kind,
    title: input.title,
    description: input.description,
    weightG: input.weightG,
    fineness: input.fineness,
    estimatedCost: input.estimatedCost,
    customerId: input.customerId,
    createdAt: deps.clock.now(),
  });

  await deps.repairOrderRepository.create(order);
  return { order };
}

/** اجرای use case انتقال وضعیت سفارش. */
export async function transitionRepairOrderUseCase(
  deps: RepairOrderDeps,
  input: TransitionRepairOrderInput,
): Promise<RepairOrderOutput> {
  const order = await deps.repairOrderRepository.findById(input.orderId, input.organizationId);
  if (!order) {
    throw new RepairOrderNotFoundError(input.orderId);
  }

  try {
    const next = transitionRepairOrder(order, input.to);
    await deps.repairOrderRepository.update(next);
    return { order: next };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('INVALID_REPAIR_TRANSITION:')) {
      const [, from, to] = error.message.split(':');
      throw new InvalidRepairTransitionError(from, to);
    }
    throw error;
  }
}
