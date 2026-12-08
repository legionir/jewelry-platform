/**
 * Production context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context production. */
export class ProductionError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'ProductionError';
  }
}

/** دستور تولید یافت نشد. */
export class ProductionOrderNotFoundError extends ProductionError {
  constructor(id: string) {
    super('PRODUCTION_ORDER_NOT_FOUND', `دستور تولید یافت نشد: ${id}`, 404);
  }
}

/** کد دستور تولید در همان سازمان تکراری است. */
export class DuplicateProductionOrderCodeError extends ProductionError {
  constructor(code: string) {
    super(
      'DUPLICATE_PRODUCTION_ORDER_CODE',
      `کد دستور تولید «${code}» در این سازمان قبلاً ثبت شده است.`,
      409,
    );
  }
}

/** انتقال وضعیت دستور تولید مجاز نیست. */
export class InvalidProductionOrderStatusTransitionError extends ProductionError {
  constructor(from: string, to: string) {
    super(
      'INVALID_PRODUCTION_ORDER_STATUS_TRANSITION',
      `انتقال وضعیت دستور تولید از «${from}» به «${to}» مجاز نیست.`,
      409,
    );
  }
}

/** انصراف دستور تولید بدون دلیل. */
export class CancelReasonRequiredError extends ProductionError {
  constructor() {
    super('CANCEL_REASON_REQUIRED', 'انصراف دستور تولید نیازمند دلیل ثبت‌شده است.', 422);
  }
}

/** BOM یافت نشد. */
export class BomNotFoundError extends ProductionError {
  constructor(id: string) {
    super('BOM_NOT_FOUND', `نسخهٔ BOM یافت نشد: ${id}`, 404);
  }
}

/** Routing یافت نشد. */
export class RoutingNotFoundError extends ProductionError {
  constructor(id: string) {
    super('ROUTING_NOT_FOUND', `نسخهٔ routing یافت نشد: ${id}`, 404);
  }
}

/** انتشار دستور تولید بدون BOM معتبر. */
export class BomRequiredForReleaseError extends ProductionError {
  constructor(productId: string) {
    super(
      'BOM_REQUIRED_FOR_RELEASE',
      `انتشار دستور تولید بدون BOM معتبر برای محصول ${productId} مجاز نیست.`,
      409,
    );
  }
}

/** انتشار دستور تولید بدون routing معتبر. */
export class RoutingRequiredForReleaseError extends ProductionError {
  constructor(productId: string) {
    super(
      'ROUTING_REQUIRED_FOR_RELEASE',
      `انتشار دستور تولید بدون routing معتبر برای محصول ${productId} مجاز نیست.`,
      409,
    );
  }
}

/** BOM نامعتبر (کامپوننت تکراری، مقدار غیرمجاز و ...). */
export class InvalidBomError extends ProductionError {
  constructor(message: string) {
    super('INVALID_BOM', message, 422);
  }
}

/** Routing نامعتبر (sequence تکراری، زمان منفی و ...). */
export class InvalidRoutingError extends ProductionError {
  constructor(message: string) {
    super('INVALID_ROUTING', message, 422);
  }
}

/** فیلد نامعتبر در دستور تولید. */
export class InvalidProductionOrderError extends ProductionError {
  constructor(message: string) {
    super('INVALID_PRODUCTION_ORDER', message, 422);
  }
}

/** مقدار عددی نامعتبر (وزن/مقدار/نرخ). */
export class InvalidDecimalError extends ProductionError {
  constructor(field: string, value: string) {
    super('INVALID_DECIMAL', `مقدار «${field}» نامعتبر است: ${value}`, 422);
  }
}

/** ورودی audit نامعتبر است. */
export class InvalidProductionAuditError extends ProductionError {
  constructor(message: string) {
    super('INVALID_PRODUCTION_AUDIT', message, 422);
  }
}

/** پروفایل استادکار/پیمانکار یافت نشد. */
export class KarigarNotFoundError extends ProductionError {
  constructor(id: string) {
    super('KARIGAR_NOT_FOUND', `پروفایل استادکار/پیمانکار یافت نشد: ${id}`, 404);
  }
}

/** کد استادکار/پیمانکار در همان سازمان تکراری است. */
export class DuplicateKarigarCodeError extends ProductionError {
  constructor(code: string) {
    super(
      'DUPLICATE_KARIGAR_CODE',
      `کد استادکار/پیمانکار «${code}» در این سازمان قبلاً ثبت شده است.`,
      409,
    );
  }
}

/** پروفایل استادکار/پیمانکار نامعتبر است. */
export class InvalidKarigarError extends ProductionError {
  constructor(message: string) {
    super('INVALID_KARIGAR', message, 422);
  }
}

/** استادکار مهارت انجام این عملیات را ندارد. */
export class KarigarNotSkilledError extends ProductionError {
  constructor(code: string, operationType: string) {
    super(
      'KARIGAR_NOT_SKILLED',
      `استادکار «${code}» برای عملیات «${operationType}» مهارت ثبت‌شده ندارد.`,
      409,
    );
  }
}

/** دستور کار (work order) یافت نشد. */
export class WorkOrderNotFoundError extends ProductionError {
  constructor(id: string) {
    super('WORK_ORDER_NOT_FOUND', `دستور کار یافت نشد: ${id}`, 404);
  }
}

/** کد دستور کار در همان سازمان تکراری است. */
export class DuplicateWorkOrderCodeError extends ProductionError {
  constructor(code: string) {
    super(
      'DUPLICATE_WORK_ORDER_CODE',
      `کد دستور کار «${code}» در این سازمان قبلاً ثبت شده است.`,
      409,
    );
  }
}

/** دستور کار نامعتبر است. */
export class InvalidWorkOrderError extends ProductionError {
  constructor(message: string) {
    super('INVALID_WORK_ORDER', message, 422);
  }
}

/** انتقال وضعیت دستور کار مجاز نیست. */
export class InvalidWorkOrderStatusTransitionError extends ProductionError {
  constructor(from: string, to: string) {
    super(
      'INVALID_WORK_ORDER_STATUS_TRANSITION',
      `انتقال وضعیت دستور کار از «${from}» به «${to}» مجاز نیست.`,
      409,
    );
  }
}

/** عملیات موردنظر در دستور کار وجود ندارد. */
export class OperationNotFoundError extends ProductionError {
  constructor(sequence: number) {
    super('OPERATION_NOT_FOUND', `عملیات با ترتیب ${sequence} در دستور کار یافت نشد.`, 404);
  }
}

/** عملیات بدون استادکار قابل شروع نیست. */
export class OperationNotAssignedError extends ProductionError {
  constructor(sequence: number) {
    super(
      'OPERATION_NOT_ASSIGNED',
      `عملیات با ترتیب ${sequence} استادکار تخصیص‌یافته ندارد.`,
      409,
    );
  }
}

/** شروع عملیات پیش از تکمیل عملیات قبلی مجاز نیست. */
export class OperationSequenceViolationError extends ProductionError {
  constructor(sequence: number, blockingSequence: number) {
    super(
      'OPERATION_SEQUENCE_VIOLATION',
      `عملیات ${sequence} تا تکمیل عملیات ${blockingSequence} قابل شروع نیست.`,
      409,
    );
  }
}

/** انصراف دستور کار بدون دلیل. */
export class WorkOrderCancelReasonRequiredError extends ProductionError {
  constructor() {
    super('WORK_ORDER_CANCEL_REASON_REQUIRED', 'انصراف دستور کار نیازمند دلیل ثبت‌شده است.', 422);
  }
}

/** Job Ticket یافت نشد. */
export class JobTicketNotFoundError extends ProductionError {
  constructor(id: string) {
    super('JOB_TICKET_NOT_FOUND', `Job Ticket یافت نشد: ${id}`, 404);
  }
}

/** کد Job Ticket در همان سازمان تکراری است. */
export class DuplicateJobTicketCodeError extends ProductionError {
  constructor(code: string) {
    super(
      'DUPLICATE_JOB_TICKET_CODE',
      `کد Job Ticket «${code}» در این سازمان قبلاً ثبت شده است.`,
      409,
    );
  }
}

/** Job Ticket نامعتبر است. */
export class InvalidJobTicketError extends ProductionError {
  constructor(message: string) {
    super('INVALID_JOB_TICKET', message, 422);
  }
}

/** انتقال وضعیت Job Ticket مجاز نیست. */
export class InvalidJobTicketStatusTransitionError extends ProductionError {
  constructor(from: string, to: string) {
    super(
      'INVALID_JOB_TICKET_STATUS_TRANSITION',
      `انتقال وضعیت Job Ticket از «${from}» به «${to}» مجاز نیست.`,
      409,
    );
  }
}

/** خط مواد در Job Ticket یافت نشد. */
export class JobTicketMaterialNotFoundError extends ProductionError {
  constructor(lineId: string) {
    super('JOB_TICKET_MATERIAL_NOT_FOUND', `خط مواد Job Ticket یافت نشد: ${lineId}`, 404);
  }
}

/** برگشت مواد بیش از مقدار تحویل‌شده. */
export class MaterialReturnExceedsIssueError extends ProductionError {
  constructor(lineId: string, issued: string, requested: string) {
    super(
      'MATERIAL_RETURN_EXCEEDS_ISSUE',
      `برگشت مواد خط ${lineId} بیش از مقدار تحویل‌شده است (تحویل: ${issued}، برگشت: ${requested}).`,
      409,
    );
  }
}

/** بستن Job Ticket با اختلاف مواد بدون دلیل. */
export class MaterialVarianceReasonRequiredError extends ProductionError {
  constructor(outstanding: string) {
    super(
      'MATERIAL_VARIANCE_REASON_REQUIRED',
      `بستن Job Ticket با اختلاف ${outstanding} گرم مواد نیازمند دلیل ثبت‌شده است.`,
      422,
    );
  }
}

/** سند مصرف/ضایعات مواد نامعتبر است. */
export class InvalidMaterialTransactionError extends ProductionError {
  constructor(message: string) {
    super('INVALID_MATERIAL_TRANSACTION', message, 422);
  }
}

/** کلید یکتایی (idempotencyKey) با داده متفاوت بازفراخوانی شده است. */
export class IdempotencyConflictError extends ProductionError {
  constructor(key: string) {
    super(
      'IDEMPOTENCY_CONFLICT',
      `کلید یکتایی «${key}» قبلاً با داده متفاوت استفاده شده است.`,
      409,
    );
  }
}

/** مجموع مصرف/ضایعات/برگشت بیش از مقدار تحویل‌شده. */
export class MaterialOverdrawError extends ProductionError {
  constructor(lineId: string, issued: string, used: string) {
    super(
      'MATERIAL_OVERDRAW',
      `مصرف/ضایعات/برگشت خط ${lineId} بیش از مقدار تحویل‌شده است (تحویل: ${issued}، مجموع: ${used}).`,
      409,
    );
  }
}

/** سابقهٔ QC برای یک دستور کار یافت نشد. */
export class QcRecordNotFoundError extends ProductionError {
  constructor(id: string) {
    super('QC_RECORD_NOT_FOUND', `سابقهٔ QC یافت نشد: ${id}`, 404);
  }
}

/** پیش از ثبت QC، دستور کار باید تکمیل (بسته) شده باشد. */
export class WorkOrderNotCompletedError extends ProductionError {
  constructor(id: string, status: string) {
    super(
      'WORK_ORDER_NOT_COMPLETED',
      `دستور کار ${id} در وضعیت «${status}» است و قبل از QC باید تکمیل شود.`,
      409,
    );
  }
}

/** پیش از ثبت QC، همهٔ Job Ticketهای دستور کار باید بسته شده باشند. */
export class JobTicketsNotClosedError extends ProductionError {
  constructor(open: string) {
    super(
      'JOB_TICKETS_NOT_CLOSED',
      `همهٔ Job Ticketهای دستور کار قبل از QC باید بسته شوند (باز: ${open}).`,
      409,
    );
  }
}
