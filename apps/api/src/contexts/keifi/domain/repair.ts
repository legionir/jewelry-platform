/**
 * Keifi context — entity سفارش تعمیر/سفارشی (repair order).
 */

/** وضعیت‌های سفارش تعمیر/سفارشی. */
export const RepairOrderStatus = {
  Received: 'received',
  InProgress: 'in_progress',
  Ready: 'ready',
  Delivered: 'delivered',
  Cancelled: 'cancelled',
} as const;

export type RepairOrderStatus = (typeof RepairOrderStatus)[keyof typeof RepairOrderStatus];

/** انتقالهای مجاز وضعیت سفارش. */
export const REPAIR_TRANSITIONS: Readonly<Record<RepairOrderStatus, readonly RepairOrderStatus[]>> = {
  [RepairOrderStatus.Received]: [RepairOrderStatus.InProgress, RepairOrderStatus.Cancelled],
  [RepairOrderStatus.InProgress]: [RepairOrderStatus.Ready, RepairOrderStatus.Cancelled],
  [RepairOrderStatus.Ready]: [RepairOrderStatus.Delivered],
  [RepairOrderStatus.Delivered]: [],
  [RepairOrderStatus.Cancelled]: [],
};

/** آیا انتقال وضعیت مجاز است؟ */
export function canTransitionRepair(from: RepairOrderStatus, to: RepairOrderStatus): boolean {
  return REPAIR_TRANSITIONS[from].includes(to);
}

/** انواع سفارش. */
export const RepairOrderKind = {
  Repair: 'repair',
  Custom: 'custom',
} as const;

export type RepairOrderKind = (typeof RepairOrderKind)[keyof typeof RepairOrderKind];

/** entity سفارش تعمیر/سفارشی. */
export interface RepairOrder {
  readonly id: string;
  readonly organizationId: string;
  readonly kind: RepairOrderKind;
  readonly title: string;
  readonly description: string;
  /** وزن اولیه به گرم (decimal دقیق). */
  readonly weightG: string;
  readonly fineness: number;
  /** برآورد هزینه به decimal دقیق. */
  readonly estimatedCost: string;
  readonly status: RepairOrderStatus;
  readonly customerId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** داده لازم برای ساخت سفارش جدید. */
export interface CreateRepairOrderInput {
  readonly id: string;
  readonly organizationId: string;
  readonly kind: RepairOrderKind;
  readonly title: string;
  readonly description: string;
  readonly weightG: string;
  readonly fineness: number;
  readonly estimatedCost: string;
  readonly customerId: string;
  readonly createdAt?: Date;
}

/** ساخت سفارش جدید (بدون side-effect). */
export function createRepairOrder(input: CreateRepairOrderInput): RepairOrder {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId: input.organizationId,
    kind: input.kind,
    title: input.title,
    description: input.description,
    weightG: input.weightG,
    fineness: input.fineness,
    estimatedCost: input.estimatedCost,
    status: RepairOrderStatus.Received,
    customerId: input.customerId,
    createdAt: now,
    updatedAt: now,
  };
}

/** انتقال وضعیت سفارش (بدون side-effect). */
export function transitionRepairOrder(
  order: RepairOrder,
  to: RepairOrderStatus,
): RepairOrder {
  if (!canTransitionRepair(order.status, to)) {
    throw new Error(`INVALID_REPAIR_TRANSITION:${order.status}:${to}`);
  }
  return { ...order, status: to, updatedAt: new Date() };
}
