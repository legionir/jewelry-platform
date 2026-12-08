/**
 * Production context — Job Ticket و سند تحویل/برگشت مواد.
 *
 * Job Ticket یک سند بین دستور کار و استادکار/پیمانکار است: مواد اولیه به
 * استادکار تحویل می‌شود (issue) و مواد مصرف‌نشده برگشت می‌خورد (return).
 * بستن Job Ticket با اختلاف (outstanding) مواد بدون دلیل ثبت‌شده مجاز نیست.
 */

import {
  InvalidJobTicketError,
  InvalidJobTicketStatusTransitionError,
  JobTicketMaterialNotFoundError,
  MaterialReturnExceedsIssueError,
  MaterialVarianceReasonRequiredError,
} from './errors.js';
import { assertNonNegativeDecimal, assertPositiveDecimal, formatDecimal, parseDecimal } from './decimal.js';

/** وضعیت Job Ticket. */
export type JobTicketStatus = 'open' | 'closed' | 'cancelled';

/** یک خط مواد در Job Ticket. */
export interface JobTicketMaterialLine {
  readonly lineId: string;
  readonly materialId: string;
  readonly description: string | null;
  readonly issuedQuantity: string;
  readonly returnedQuantity: string;
  readonly issuedAt: Date;
  readonly returnedAt: Date | null;
}

/** Job Ticket. */
export interface JobTicket {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly workOrderId: string;
  readonly productionOrderId: string;
  readonly karigarId: string;
  readonly status: JobTicketStatus;
  readonly lines: readonly JobTicketMaterialLine[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly closedAt: Date | null;
  readonly closeReason: string | null;
  readonly cancelReason: string | null;
}

/** ورودی ساخت Job Ticket. */
export interface CreateJobTicketInput {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly workOrderId: string;
  readonly productionOrderId: string;
  readonly karigarId: string;
  readonly createdAt: Date;
}

/** ورودی تحویل مواد (issue). */
export interface IssueMaterialInput {
  readonly lineId: string;
  readonly materialId: string;
  readonly description?: string | null;
  readonly quantity: string;
  readonly issuedAt: Date;
}

/** ورودی برگشت مواد (return). */
export interface ReturnMaterialInput {
  readonly lineId: string;
  readonly quantity: string;
  readonly returnedAt: Date;
}

function assertValidDate(value: Date, field: string): void {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new InvalidJobTicketError(`تاریخ «${field}» نامعتبر است.`);
  }
}

/** ساخت Job Ticket در وضعیت open. */
export function createJobTicket(input: CreateJobTicketInput): JobTicket {
  if (typeof input.code !== 'string' || input.code.trim().length === 0) {
    throw new InvalidJobTicketError('کد Job Ticket الزامی است.');
  }
  if (typeof input.workOrderId !== 'string' || input.workOrderId.trim().length === 0) {
    throw new InvalidJobTicketError('شناسهٔ دستور کار Job Ticket الزامی است.');
  }
  if (typeof input.karigarId !== 'string' || input.karigarId.trim().length === 0) {
    throw new InvalidJobTicketError('شناسهٔ استادکار Job Ticket الزامی است.');
  }
  assertValidDate(input.createdAt, 'createdAt');

  return {
    id: input.id,
    organizationId: input.organizationId,
    code: input.code.trim(),
    workOrderId: input.workOrderId,
    productionOrderId: input.productionOrderId,
    karigarId: input.karigarId,
    status: 'open',
    lines: [],
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    closedAt: null,
    closeReason: null,
    cancelReason: null,
  };
}

/** یافتن خط مواد با lineId مشخص یا پرتاب عدم وجود. */
export function findMaterialLine(jobTicket: JobTicket, lineId: string): JobTicketMaterialLine {
  const line = jobTicket.lines.find((item) => item.lineId === lineId);
  if (line === undefined) {
    throw new JobTicketMaterialNotFoundError(lineId);
  }
  return line;
}

/** تحویل مواد به استادکار (issue). */
export function issueMaterial(jobTicket: JobTicket, input: IssueMaterialInput): JobTicket {
  if (jobTicket.status !== 'open') {
    throw new InvalidJobTicketStatusTransitionError(jobTicket.status, jobTicket.status);
  }
  assertValidDate(input.issuedAt, 'issuedAt');
  const quantity = assertPositiveDecimal(input.quantity, 'quantity');
  if (typeof input.materialId !== 'string' || input.materialId.trim().length === 0) {
    throw new InvalidJobTicketError('شناسهٔ ماده برای تحویل الزامی است.');
  }

  const line: JobTicketMaterialLine = {
    lineId: input.lineId,
    materialId: input.materialId.trim(),
    description: input.description ?? null,
    issuedQuantity: quantity,
    returnedQuantity: '0',
    issuedAt: input.issuedAt,
    returnedAt: null,
  };
  const lines = [...jobTicket.lines, line];
  return { ...jobTicket, lines, updatedAt: input.issuedAt };
}

/** برگشت مواد از استادکار (return) — نمی‌تواند بیش از تحویل باشد. */
export function returnMaterial(jobTicket: JobTicket, input: ReturnMaterialInput): JobTicket {
  if (jobTicket.status !== 'open') {
    throw new InvalidJobTicketStatusTransitionError(jobTicket.status, jobTicket.status);
  }
  const line = findMaterialLine(jobTicket, input.lineId);
  assertValidDate(input.returnedAt, 'returnedAt');
  const returned = assertNonNegativeDecimal(input.quantity, 'quantity');
  const issued = parseDecimal(line.issuedQuantity, 'issuedQuantity');
  const returnedScaled = parseDecimal(returned, 'returnedQuantity');

  if (returnedScaled > issued) {
    throw new MaterialReturnExceedsIssueError(input.lineId, line.issuedQuantity, returned);
  }

  const lines = jobTicket.lines.map((item) =>
    item.lineId === input.lineId
      ? {
          ...item,
          returnedQuantity: formatDecimal(returnedScaled),
          returnedAt: input.returnedAt,
        }
      : item,
  );
  return { ...jobTicket, lines, updatedAt: input.returnedAt };
}

/** جمع اختلاف مواد (issued - returned) در گرم. */
export function outstandingQuantity(jobTicket: JobTicket): string {
  let total = 0n;
  for (const line of jobTicket.lines) {
    total += parseDecimal(line.issuedQuantity, 'issuedQuantity');
    total -= parseDecimal(line.returnedQuantity, 'returnedQuantity');
  }
  return formatDecimal(total);
}

/**
 * بستن Job Ticket.
 *
 * قاعده: اگر اختلاف مواد (outstanding) صفر نیست، دلیل ثبت‌شده الزامی است.
 */
export function closeJobTicket(jobTicket: JobTicket, reason: string | null, at: Date): JobTicket {
  if (jobTicket.status !== 'open') {
    throw new InvalidJobTicketStatusTransitionError(jobTicket.status, 'closed');
  }
  assertValidDate(at, 'closedAt');

  const outstanding = outstandingQuantity(jobTicket);
  if (parseDecimal(outstanding, 'outstanding') !== 0n) {
    if (reason === null || reason.trim().length === 0) {
      throw new MaterialVarianceReasonRequiredError(outstanding);
    }
    return {
      ...jobTicket,
      status: 'closed',
      closedAt: at,
      closeReason: reason.trim(),
      updatedAt: at,
    };
  }

  return {
    ...jobTicket,
    status: 'closed',
    closedAt: at,
    closeReason: null,
    updatedAt: at,
  };
}

/** انصراف Job Ticket با دلیل. */
export function cancelJobTicket(jobTicket: JobTicket, reason: string, at: Date): JobTicket {
  if (jobTicket.status !== 'open') {
    throw new InvalidJobTicketStatusTransitionError(jobTicket.status, 'cancelled');
  }
  assertValidDate(at, 'cancelledAt');
  if (reason.trim().length === 0) {
    throw new InvalidJobTicketError('انصراف Job Ticket نیازمند دلیل ثبت‌شده است.');
  }
  return { ...jobTicket, status: 'cancelled', cancelReason: reason.trim(), updatedAt: at };
}
