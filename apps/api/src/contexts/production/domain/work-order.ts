/**
 * Production context — دستور کار (Work Order) و عملیات آن.
 *
 * هر دستور کار متعلق به یک دستور تولید (ProductionOrder) و در scope سازمان است.
 * عملیات‌ها از routing snapshot دستور تولید ساخته می‌شوند؛ هر عملیات به یک
 * استادکار/پیمانکار تخصیص می‌یابد و ترتیب (sequence) آن رعایت می‌شود.
 */

import { OperationNotFoundError, InvalidWorkOrderError, InvalidWorkOrderStatusTransitionError } from './errors.js';
import { type OperationType, type RoutingOperation } from './routing.js';

/** وضعیت‌های مجاز دستور کار. */
export type WorkOrderStatus = 'draft' | 'released' | 'in_progress' | 'completed' | 'cancelled';

/** وضعیت یک عملیات در دستور کار. */
export type OperationStatus = 'pending' | 'in_progress' | 'completed';

/** یک عملیات در دستور کار (از routing snapshot). */
export interface WorkOrderOperation {
  readonly sequence: number;
  readonly operationType: OperationType;
  readonly workCenterId: string;
  readonly standardMinutes: string;
  readonly setupMinutes: string;
  readonly status: OperationStatus;
  readonly assignedKarigarId: string | null;
  readonly startedAt: Date | null;
  readonly completedAt: Date | null;
}

/** دستور کار. */
export interface WorkOrder {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly productionOrderId: string;
  readonly status: WorkOrderStatus;
  readonly operations: readonly WorkOrderOperation[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly cancelReason: string | null;
}

/** ورودی ساخت دستور کار. */
export interface CreateWorkOrderInput {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly productionOrderId: string;
  readonly operations: readonly RoutingOperation[];
  readonly createdAt: Date;
}

/** ورودی تخصیص یک عملیات به استادکار. */
export interface AssignOperationInput {
  readonly sequence: number;
  readonly karigarId: string;
}

/** ورودی تغییر وضعیت یک عملیات. */
export interface ChangeOperationStatusInput {
  readonly sequence: number;
  readonly to: 'in_progress' | 'completed';
  readonly changedAt: Date;
}

const ALLOWED_TRANSITIONS: Readonly<Record<WorkOrderStatus, readonly WorkOrderStatus[]>> = {
  draft: ['released', 'cancelled'],
  released: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

/** آیا انتقال وضعیت دستور کار مجاز است؟ */
export function canWorkOrderTransition(from: WorkOrderStatus, to: WorkOrderStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

function assertValidDate(value: Date, field: string): void {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new InvalidWorkOrderError(`تاریخ «${field}» نامعتبر است.`);
  }
}

/** ساخت دستور کار در وضعیت draft با عملیات‌های از routing snapshot. */
export function createWorkOrder(input: CreateWorkOrderInput): WorkOrder {
  if (typeof input.code !== 'string' || input.code.trim().length === 0) {
    throw new InvalidWorkOrderError('کد دستور کار الزامی است.');
  }
  if (typeof input.productionOrderId !== 'string' || input.productionOrderId.trim().length === 0) {
    throw new InvalidWorkOrderError('شناسهٔ دستور تولید دستور کار الزامی است.');
  }
  assertValidDate(input.createdAt, 'createdAt');

  const operations: WorkOrderOperation[] = input.operations.map((op) => ({
    sequence: op.sequence,
    operationType: op.operationType,
    workCenterId: op.workCenterId,
    standardMinutes: op.standardMinutes,
    setupMinutes: op.setupMinutes,
    status: 'pending',
    assignedKarigarId: null,
    startedAt: null,
    completedAt: null,
  }));

  if (operations.length === 0) {
    throw new InvalidWorkOrderError('دستور کار نیازمند حداقل یک عملیات است.');
  }
  operations.sort((a, b) => a.sequence - b.sequence);

  return {
    id: input.id,
    organizationId: input.organizationId,
    code: input.code.trim(),
    productionOrderId: input.productionOrderId,
    status: 'draft',
    operations,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    cancelReason: null,
  };
}

/** یافتن عملیات با sequence مشخص یا پرتاب عدم وجود. */
export function findOperation(workOrder: WorkOrder, sequence: number): WorkOrderOperation {
  const operation = workOrder.operations.find((op) => op.sequence === sequence);
  if (operation === undefined) {
    throw new OperationNotFoundError(sequence);
  }
  return operation;
}

/** انتشار دستور کار (draft → released). */
export function releaseWorkOrder(workOrder: WorkOrder, at: Date): WorkOrder {
  if (!canWorkOrderTransition(workOrder.status, 'released')) {
    throw new InvalidWorkOrderStatusTransitionError(workOrder.status, 'released');
  }
  assertValidDate(at, 'releasedAt');
  return { ...workOrder, status: 'released', updatedAt: at };
}

/** تخصیص عملیات به استادکار/پیمانکار. */
export function assignOperation(workOrder: WorkOrder, input: AssignOperationInput): WorkOrder {
  if (workOrder.status === 'cancelled' || workOrder.status === 'completed') {
    throw new InvalidWorkOrderStatusTransitionError(workOrder.status, workOrder.status);
  }
  const operation = findOperation(workOrder, input.sequence);
  if (operation.status !== 'pending') {
    throw new InvalidWorkOrderError(
      `عملیات ${input.sequence} در وضعیت «${operation.status}» قابل تخصیص نیست.`,
    );
  }
  if (typeof input.karigarId !== 'string' || input.karigarId.trim().length === 0) {
    throw new InvalidWorkOrderError('شناسهٔ استادکار تخصیص الزامی است.');
  }

  const operations = workOrder.operations.map((op) =>
    op.sequence === input.sequence
      ? { ...op, assignedKarigarId: input.karigarId.trim() }
      : op,
  );
  return { ...workOrder, operations, updatedAt: new Date() };
}

/**
 * تغییر وضعیت یک عملیات.
 *
 * - شروع (in_progress): نیازمند تخصیص استادکار و تکمیل عملیات قبلی (sequence پایین‌تر).
 * - تکمیل (completed): فقط از in_progress.
 */
export function changeOperationStatus(workOrder: WorkOrder, input: ChangeOperationStatusInput): WorkOrder {
  const operation = findOperation(workOrder, input.sequence);
  assertValidDate(input.changedAt, 'changedAt');

  if (input.to === 'in_progress') {
    if (workOrder.status !== 'released' && workOrder.status !== 'in_progress') {
      throw new InvalidWorkOrderStatusTransitionError(workOrder.status, 'in_progress');
    }
    if (operation.status !== 'pending') {
      throw new InvalidWorkOrderError(
        `عملیات ${input.sequence} از وضعیت «${operation.status}» قابل شروع نیست.`,
      );
    }
    if (operation.assignedKarigarId === null) {
      throw new InvalidWorkOrderError(
        `عملیات ${input.sequence} قبل از شروع نیازمند تخصیص استادکار است.`,
      );
    }
    const blocking = workOrder.operations.find(
      (op) => op.sequence < input.sequence && op.status !== 'completed',
    );
    if (blocking !== undefined) {
      throw new InvalidWorkOrderError(
        `عملیات ${input.sequence} تا تکمیل عملیات ${blocking.sequence} قابل شروع نیست.`,
      );
    }
    const operations = workOrder.operations.map((op) =>
      op.sequence === input.sequence
        ? { ...op, status: 'in_progress' as const, startedAt: input.changedAt }
        : op,
    );
    const status: WorkOrderStatus = workOrder.status === 'released' ? 'in_progress' : workOrder.status;
    return { ...workOrder, status, operations, updatedAt: input.changedAt };
  }

  if (input.to === 'completed') {
    if (operation.status !== 'in_progress') {
      throw new InvalidWorkOrderError(
        `عملیات ${input.sequence} فقط از وضعیت در حال اجرا قابل تکمیل است.`,
      );
    }
    const operations = workOrder.operations.map((op) =>
      op.sequence === input.sequence
        ? { ...op, status: 'completed' as const, completedAt: input.changedAt }
        : op,
    );
    return { ...workOrder, operations, updatedAt: input.changedAt };
  }

  return workOrder;
}

/** آیا همهٔ عملیات‌ها تکمیل شده‌اند؟ */
export function allOperationsCompleted(workOrder: WorkOrder): boolean {
  return workOrder.operations.every((op) => op.status === 'completed');
}

/** تکمیل دستور کار پس از تکمیل همهٔ عملیات‌ها. */
export function completeWorkOrder(workOrder: WorkOrder, at: Date): WorkOrder {
  if (!canWorkOrderTransition(workOrder.status, 'completed')) {
    throw new InvalidWorkOrderStatusTransitionError(workOrder.status, 'completed');
  }
  assertValidDate(at, 'completedAt');
  if (!allOperationsCompleted(workOrder)) {
    throw new InvalidWorkOrderError('تکمیل دستور کار نیازمند تکمیل همهٔ عملیات‌ها است.');
  }
  return { ...workOrder, status: 'completed', updatedAt: at };
}

/** انصراف دستور کار با دلیل. */
export function cancelWorkOrder(workOrder: WorkOrder, reason: string, at: Date): WorkOrder {
  if (!canWorkOrderTransition(workOrder.status, 'cancelled')) {
    throw new InvalidWorkOrderStatusTransitionError(workOrder.status, 'cancelled');
  }
  assertValidDate(at, 'cancelledAt');
  if (typeof reason !== 'string' || reason.trim().length === 0) {
    throw new InvalidWorkOrderError('انصراف دستور کار نیازمند دلیل ثبت‌شده است.');
  }
  return { ...workOrder, status: 'cancelled', cancelReason: reason.trim(), updatedAt: at };
}
