/**
 * Financial Accounting context — خطاهای دامنه.
 *
 * همهٔ خطاها کد پایدار و پیام فارسی دارند تا لایهٔ presentation بتواند
 * بدون وابستگی به جزئیات، آن‌ها را به پاسخ استاندارد نگاشت کند.
 */

/** خطای پایهٔ دامنهٔ مالی. */
export class FinancialError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 422) {
    super(message);
    this.name = 'FinancialError';
    this.code = code;
    this.status = status;
  }
}

/** حساب دفتری یافت نشد. */
export class AccountNotFoundError extends FinancialError {
  constructor(accountId: string) {
    super('ACCOUNT_NOT_FOUND', `حساب دفتری با شناسهٔ ${accountId} یافت نشد.`);
  }
}

/** کد حساب در همان سازمان تکراری است. */
export class DuplicateAccountCodeError extends FinancialError {
  constructor(code: string) {
    super('DUPLICATE_ACCOUNT_CODE', `کد حساب «${code}» در این سازمان قبلاً ثبت شده است.`);
  }
}

/** دفتر ورودی بدون دوطرفه‌بودن ساخته نشده است. */
export class UnbalancedJournalError extends FinancialError {
  constructor(debitTotal: string, creditTotal: string) {
    super(
      'UNBALANCED_JOURNAL',
      `دفتر ورودی متوازن نیست: مجموع بدهکار ${debitTotal} ریال، مجموع بستانکار ${creditTotal} ریال.`,
    );
  }
}

/** دفتر ورودی یافت نشد. */
export class JournalEntryNotFoundError extends FinancialError {
  constructor(journalEntryId: string) {
    super('JOURNAL_ENTRY_NOT_FOUND', `دفتر ورودی با شناسهٔ ${journalEntryId} یافت نشد.`);
  }
}

/** دفتر ورودی از قبل posted است. */
export class AlreadyPostedError extends FinancialError {
  constructor(journalEntryId: string) {
    super('ALREADY_POSTED', `دفتر ورودی ${journalEntryId} از قبل posted است.`);
  }
}

/** دفتر ورودی از قبل معکوس شده است. */
export class AlreadyReversedError extends FinancialError {
  constructor(journalEntryId: string) {
    super('ALREADY_REVERSED', `دفتر ورودی ${journalEntryId} از قبل معکوس شده است.`);
  }
}

/** نوع حساب با خط دفتر ورودی سازگار نیست. */
export class InvalidAccountTypeError extends FinancialError {
  constructor(accountId: string, type: string) {
    super('INVALID_ACCOUNT_TYPE', `حساب ${accountId} با نوع «${type}» برای این خط دفتر ورودی معتبر نیست.`);
  }
}

/** چک یافت نشد. */
export class ChequeNotFoundError extends FinancialError {
  constructor(chequeId: string) {
    super('CHEQUE_NOT_FOUND', `چک با شناسهٔ ${chequeId} یافت نشد.`);
  }
}

/** انتقال وضعیت چک نامعتبر است. */
export class ChequeStatusError extends FinancialError {
  constructor(chequeId: string, from: string, to: string) {
    super(
      'INVALID_CHEQUE_STATUS_TRANSITION',
      `انتقال وضعیت چک ${chequeId} از «${from}» به «${to}» مجاز نیست.`,
    );
  }
}

/** دورهٔ حسابداری یافت نشد. */
export class FiscalPeriodNotFoundError extends FinancialError {
  constructor(fiscalPeriodId: string) {
    super('FISCAL_PERIOD_NOT_FOUND', `دورهٔ حسابداری با شناسهٔ ${fiscalPeriodId} یافت نشد.`);
  }
}

/** دوره از قبل بسته شده است. */
export class PeriodAlreadyClosedError extends FinancialError {
  constructor(label: string) {
    super('PERIOD_ALREADY_CLOSED', `دورهٔ «${label}» از قبل بسته شده است.`);
  }
}

/** دوره بسته نیست و بازگشایی لازم نیست. */
export class PeriodNotClosedError extends FinancialError {
  constructor(label: string) {
    super('PERIOD_NOT_CLOSED', `دورهٔ «${label}» بسته نشده است.`);
  }
}

/** بازگشایی دوره بدون permission صریح. */
export class PeriodReopenForbiddenError extends FinancialError {
  constructor() {
    super('PERIOD_REOPEN_FORBIDDEN', 'بازگشایی دورهٔ بسته فقط با permission صریح «fiscal-period:reopen» مجاز است.');
  }
}

/** بازگشایی دوره بدون ورودی audit. */
export class PeriodReopenAuditMissingError extends FinancialError {
  constructor() {
    super('PERIOD_REOPEN_AUDIT_REQUIRED', 'بازگشایی دوره باید یک ورودی audit ثبت کند.');
  }
}

/** دوره با مجموع نامتوازن بسته نمی‌شود. */
export class UnbalancedPeriodCloseError extends FinancialError {
  constructor(debitTotal: string, creditTotal: string) {
    super(
      'UNBALANCED_PERIOD_CLOSE',
      `دوره نمی‌تواند بسته شود: مجموع بدهکار ${debitTotal} ریال و بستانکار ${creditTotal} ریال برابر نیست.`,
    );
  }
}

/** تاریخ دفتر خارج از بازهٔ دوره است. */
export class JournalOutsidePeriodError extends FinancialError {
  constructor(label: string) {
    super('JOURNAL_OUTSIDE_PERIOD', `تاریخ دفتر در بازهٔ دورهٔ «${label}» قرار نمی‌گیرد.`);
  }
}

/** مقدار ledger در ثبت شمارش تغییر کرده است. */
export class LedgerAmountMutatedError extends FinancialError {
  constructor() {
    super('LEDGER_AMOUNT_MUTATED', 'مقدار ledger در ثبت شمارش تغییر کرده است؛ adjustment باید از طریق دفتر انجام شود.');
  }
}

/** adjustment بدون دلیل. */
export class AdjustmentReasonRequiredError extends FinancialError {
  constructor() {
    super('ADJUSTMENT_REASON_REQUIRED', 'هر adjustment باید دلیل مشخصی داشته باشد.');
  }
}

/** شمارشی که مغایرت ندارد. */
export class ReconciliationAlreadyMatchedError extends FinancialError {
  constructor() {
    super('RECONCILIATION_ALREADY_MATCHED', 'این شمارش مغایرت ندارد؛ adjustment ایجاد نمی‌شود.');
  }
}

/** بازبینی بدون permission. */
export class ReviewPermissionDeniedError extends FinancialError {
  constructor() {
    super('REVIEW_PERMISSION_DENIED', 'بازبینی دفتر فقط با permission صریح «journal:review» مجاز است.');
  }
}

/** دفتر در وضعیت قابل بازبینی نیست. */
export class EntryNotReviewableError extends FinancialError {
  constructor(status: string) {
    super('ENTRY_NOT_REVIEWABLE', `دفتر با وضعیت «${status}» قابل بازبینی نیست.`);
  }
}
