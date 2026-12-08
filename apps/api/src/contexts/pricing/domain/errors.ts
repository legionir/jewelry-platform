/**
 * Pricing context — خطاهای دامنه‌ای.
 */
import { DomainError } from '../../../plugins/error-handler.js';
export class PricingError extends DomainError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'PricingError';
  }
}
export class InvalidMoneyError extends PricingError {
  constructor(field: string, value: string) {
    super('INVALID_MONEY', `مقدار «${field}» نامعتبر است: ${value}`, 422);
  }
}
export class DocumentNotFoundError extends PricingError {
  constructor(type: string, id: string) {
    super(`${type.toUpperCase()}_NOT_FOUND`, `سند «${type}» یافت نشد: ${id}`, 404);
  }
}
export class DuplicateDocumentCodeError extends PricingError {
  constructor(_type: string, code: string) {
    super('DUPLICATE_DOCUMENT_CODE', `کد «${code}» در این سازمان تکراری است.`, 409);
  }
}
export class InvalidRuleError extends PricingError {
  constructor(message: string) {
    super('INVALID_PRICING_RULE', message, 422);
  }
}
