/**
 * Gold Ledger context — خطاهای دامنه‌ای.
 *
 * هر خطا یک code پایدار دارد که error handler سراسری به پاسخ استاندارد
 * {error:{code,message}} نگاشت می‌کند.
 */

import { DomainError } from '../../../plugins/error-handler.js';

/** خطای پایه context gold-ledger. */
export class GoldLedgerError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'GoldLedgerError';
  }
}

/** حساب فلز یافت نشد. */
export class MetalAccountNotFoundError extends GoldLedgerError {
  constructor(id: string) {
    super('METAL_ACCOUNT_NOT_FOUND', `حساب فلز یافت نشد: ${id}`, 404);
  }
}

/** عیار نامعتبر (باید integer بین 1 و 1000 بر مبنای 1000 باشد). */
export class InvalidFinenessError extends GoldLedgerError {
  constructor(fineness: number) {
    super('INVALID_FINENESS', `عیار نامعتبر است (باید بین 1 و 1000 باشد): ${fineness}`);
  }
}

/** وزن نامعتبر (منفی یا خارج از قالب NUMERIC(20,6)). */
export class InvalidWeightError extends GoldLedgerError {
  constructor(weightG: string) {
    super('INVALID_WEIGHT', `وزن نامعتبر است: ${weightG}`);
  }
}

/** حرکت فلز یافت نشد. */
export class MovementNotFoundError extends GoldLedgerError {
  constructor(id: string) {
    super('MOVEMENT_NOT_FOUND', `حرکت فلز یافت نشد: ${id}`, 404);
  }
}

/** حرکت قبلاً معکوس شده است (reversal idempotent است). */
export class AlreadyReversedError extends GoldLedgerError {
  constructor(id: string) {
    super('ALREADY_REVERSED', `حرکت قبلاً معکوس شده است: ${id}`, 409);
  }
}

/** حرکت معکوس خودش قابل معکوس شدن نیست. */
export class CannotReverseReversalError extends GoldLedgerError {
  constructor(id: string) {
    super('CANNOT_REVERSE_REVERSAL', `حرکت معکوس قابل معکوس شدن نیست: ${id}`, 409);
  }
}

/** کد حساب فلز نامعتبر است. */
export class InvalidMetalAccountCodeError extends GoldLedgerError {
  constructor(code: string) {
    super('INVALID_METAL_ACCOUNT_CODE', `کد حساب فلز نامعتبر است: ${code}`);
  }
}

/** نام حساب فلز نامعتبر است. */
export class InvalidMetalAccountNameError extends GoldLedgerError {
  constructor() {
    super('INVALID_METAL_ACCOUNT_NAME', 'نام حساب فلز نامعتبر است.');
  }
}

/** کد حساب فلز در سازمان تکراری است. */
export class DuplicateMetalAccountCodeError extends GoldLedgerError {
  constructor(code: string) {
    super('DUPLICATE_METAL_ACCOUNT_CODE', `کد حساب فلز قبلاً استفاده شده است: ${code}`, 409);
  }
}

/** موجودی حساب پس از حرکت منفی می‌شود. */
export class NegativeMetalBalanceError extends GoldLedgerError {
  constructor(accountId: string) {
    super('INSUFFICIENT_METAL_BALANCE', `موجودی حساب فلز کافی نیست: ${accountId}`, 409);
  }
}

/** یک کلید idempotency قبلی با payload متفاوت استفاده شده است. */
export class IdempotencyKeyConflictError extends GoldLedgerError {
  constructor() {
    super('IDEMPOTENCY_KEY_CONFLICT', 'این کلید idempotency قبلاً با درخواست دیگری استفاده شده است.', 409);
  }
}
