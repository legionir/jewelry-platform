/**
 * Production context — موجودیت دستور تولید (ProductionOrder).
 *
 * دستور تولید یک سند سازمانی است که تولید یک محصول را از draft تا closed
 * هدایت می‌کند. نسخهٔ BOM و routing در لحظهٔ انتشار در سند snapshot می‌شود؛
 * تغییر نسخهٔ master پس از انتشار، snapshot سفارش را به‌صورت retroactive
 * تغییر نمی‌دهد.
 */

import {
  CancelReasonRequiredError,
  InvalidProductionOrderError,
  InvalidProductionOrderStatusTransitionError,
} from './errors.js';
import { assertPositiveDecimal } from './decimal.js';

/** وضعیت‌های مجاز دستور تولید. */
export type ProductionOrderStatus =
  | 'draft'
  | 'released'
  | 'in_progress'
  | 'completed'
  | 'closed'
  | 'cancelled';

/** اولویت دستور تولید. */
export type ProductionPriority = 'low' | 'normal' | 'high' | 'urgent';

/** وزن عددی اولویت برای مرتب‌سازی planning board (بزرگ‌تر = فوری‌تر). */
export const PRIORITY_WEIGHT: Readonly<Record<ProductionPriority, number>> = {
  low: 1,
  normal: 2,
  high: 3,
  urgent: 4,
};

/** موجودیت دستور تولید. */
export interface ProductionOrder {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly productId: string;
  readonly quantity: string;
  readonly status: ProductionOrderStatus;
  readonly requestedDate: Date;
  readonly promisedDate: Date | null;
  readonly priority: ProductionPriority;
  readonly notes: string | null;
  /** snapshot نسخهٔ BOM در لحظهٔ انتشار (null تا قبل از انتشار). */
  readonly bomVersionId: string | null;
  /** snapshot نسخهٔ routing در لحظهٔ انتشار (null تا قبل از انتشار). */
  readonly routingVersionId: string | null;
  readonly releasedAt: Date | null;
  readonly closedAt: Date | null;
  readonly cancelReason: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** ورودی ساخت دستور تولید. */
export interface CreateProductionOrderInput {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly productId: string;
  readonly quantity: string;
  readonly requestedDate: Date;
  readonly promisedDate?: Date | null;
  readonly priority?: ProductionPriority;
  readonly notes?: string | null;
  readonly createdAt: Date;
}

/** الگوی کد دستور تولید: حروف/اعداد/خط تیره، ۱ تا ۵۰ کاراکتر. */
const ORDER_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$/;

const PRIORITIES: readonly ProductionPriority[] = ['low', 'normal', 'high', 'urgent'];

/** اعتبارسنجی کد دستور تولید. */
export function assertProductionOrderCode(code: string): void {
  if (typeof code !== 'string' || !ORDER_CODE_PATTERN.test(code)) {
    throw new InvalidProductionOrderError(`کد دستور تولید نامعتبر است: ${code}`);
  }
}

/** اعتبارسنجی اولویت. */
export function assertProductionPriority(priority: string): asserts priority is ProductionPriority {
  if (!PRIORITIES.includes(priority as ProductionPriority)) {
    throw new InvalidProductionOrderError(`اولویت دستور تولید نامعتبر است: ${priority}`);
  }
}

/** اعتبارسنجی تاریخ (نه NaN). */
function assertValidDate(value: Date, field: string): void {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new InvalidProductionOrderError(`تاریخ «${field}» نامعتبر است.`);
  }
}

/** ساخت دستور تولید در وضعیت draft با اعتبارسنجی کامل. */
export function createProductionOrder(input: CreateProductionOrderInput): ProductionOrder {
  assertProductionOrderCode(input.code);
  if (typeof input.productId !== 'string' || input.productId.trim().length === 0) {
    throw new InvalidProductionOrderError('شناسهٔ محصول دستور تولید الزامی است.');
  }
  const quantity = assertPositiveDecimal(input.quantity, 'quantity');
  assertValidDate(input.requestedDate, 'requestedDate');
  if (input.promisedDate !== undefined && input.promisedDate !== null) {
    assertValidDate(input.promisedDate, 'promisedDate');
    if (input.promisedDate.getTime() < input.requestedDate.getTime()) {
      throw new InvalidProductionOrderError(
        'تاریخ وعده نباید پیش از تاریخ درخواست باشد.',
      );
    }
  }
  const priority = input.priority ?? 'normal';
  assertProductionPriority(priority);
  const notes = input.notes ?? null;
  if (notes !== null && notes.length > 2000) {
    throw new InvalidProductionOrderError('یادداشت دستور تولید حداکثر ۲۰۰۰ کاراکتر است.');
  }

  return {
    id: input.id,
    organizationId: input.organizationId,
    code: input.code,
    productId: input.productId.trim(),
    quantity,
    status: 'draft',
    requestedDate: input.requestedDate,
    promisedDate: input.promisedDate ?? null,
    priority,
    notes,
    bomVersionId: null,
    routingVersionId: null,
    releasedAt: null,
    closedAt: null,
    cancelReason: null,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
  };
}

/** جدول انتقال‌های مجاز وضعیت. */
const ALLOWED_TRANSITIONS: Readonly<Record<ProductionOrderStatus, readonly ProductionOrderStatus[]>> = {
  draft: ['released', 'cancelled'],
  released: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: ['closed'],
  closed: [],
  cancelled: [],
};

/** آیا انتقال وضعیت مجاز است؟ */
export function canTransition(from: ProductionOrderStatus, to: ProductionOrderStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/** اعتبارسنجی انتقال وضعیت (بدون تغییر سند). */
export function assertTransition(from: ProductionOrderStatus, to: ProductionOrderStatus): void {
  if (!canTransition(from, to)) {
    throw new InvalidProductionOrderStatusTransitionError(from, to);
  }
}

/**
 * انتشار دستور تولید: فقط از draft و فقط با BOM و routing معتبر.
 *
 * نسخه‌های BOM/routing در همین لحظه در سند snapshot می‌شوند تا تغییر نسخهٔ
 * master بعدی روی این سفارش اثر نگذارد.
 */
export function releaseProductionOrder(
  order: ProductionOrder,
  input: {
    readonly bomVersionId: string;
    readonly routingVersionId: string;
    readonly releasedAt: Date;
  },
): ProductionOrder {
  assertTransition(order.status, 'released');
  if (typeof input.bomVersionId !== 'string' || input.bomVersionId.trim().length === 0) {
    throw new InvalidProductionOrderError('انتشار دستور تولید نیازمند نسخهٔ BOM است.');
  }
  if (typeof input.routingVersionId !== 'string' || input.routingVersionId.trim().length === 0) {
    throw new InvalidProductionOrderError('انتشار دستور تولید نیازمند نسخهٔ routing است.');
  }
  assertValidDate(input.releasedAt, 'releasedAt');

  return {
    ...order,
    status: 'released',
    bomVersionId: input.bomVersionId,
    routingVersionId: input.routingVersionId,
    releasedAt: input.releasedAt,
    updatedAt: input.releasedAt,
  };
}

/**
 * تغییر وضعیت دستور تولید.
 *
 * - انصراف (cancelled) نیازمند دلیل غیرخالی است.
 * - بستن (closed) فقط از completed و با ثبت زمان بستن انجام می‌شود.
 */
export function changeProductionOrderStatus(
  order: ProductionOrder,
  input: {
    readonly to: ProductionOrderStatus;
    readonly changedAt: Date;
    readonly reason?: string | null;
  },
): ProductionOrder {
  assertTransition(order.status, input.to);
  assertValidDate(input.changedAt, 'changedAt');

  if (input.to === 'cancelled') {
    const reason = input.reason ?? '';
    if (reason.trim().length === 0) {
      throw new CancelReasonRequiredError();
    }
    return {
      ...order,
      status: 'cancelled',
      cancelReason: reason.trim(),
      updatedAt: input.changedAt,
    };
  }

  if (input.to === 'closed') {
    return {
      ...order,
      status: 'closed',
      closedAt: input.changedAt,
      updatedAt: input.changedAt,
    };
  }

  return {
    ...order,
    status: input.to,
    updatedAt: input.changedAt,
  };
}

/** آیا دستور تولید در وضعیت پایانی است؟ */
export function isTerminalStatus(status: ProductionOrderStatus): boolean {
  return status === 'closed' || status === 'cancelled';
}

/** آیا دستور تولید قابل ویرایش آزاد است؟ (فقط draft) */
export function isEditable(order: ProductionOrder): boolean {
  return order.status === 'draft';
}
