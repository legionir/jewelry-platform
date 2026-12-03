/*
 * کلاس‌های خطای API با کد و کد وضعیت HTTP.
 * کدها با shared/domain/errors هم‌خوانی دارند.
 */

export class ApiError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(message: string, options: { code: string; statusCode: number; details?: unknown }) {
    super(message);
    this.name = new.target.name;
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.details = options.details;
  }
}

export class BadRequestError extends ApiError {
  constructor(message = 'Bad request', details?: unknown) {
    super(message, { code: 'BAD_REQUEST', statusCode: 400, details });
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message = 'Authentication required', details?: unknown) {
    super(message, { code: 'UNAUTHORIZED', statusCode: 401, details });
  }
}

export class ForbiddenError extends ApiError {
  constructor(message = 'Permission denied', details?: unknown) {
    super(message, { code: 'FORBIDDEN', statusCode: 403, details });
  }
}

export class NotFoundError extends ApiError {
  constructor(message = 'Resource not found', details?: unknown) {
    super(message, { code: 'NOT_FOUND', statusCode: 404, details });
  }
}

export class ConflictError extends ApiError {
  constructor(message = 'Resource conflict', details?: unknown) {
    super(message, { code: 'CONFLICT', statusCode: 409, details });
  }
}

export class UnprocessableError extends ApiError {
  constructor(message = 'Validation failed', details?: unknown) {
    super(message, { code: 'UNPROCESSABLE_ENTITY', statusCode: 422, details });
  }
}

export class InternalServerError extends ApiError {
  constructor(message = 'Internal server error', details?: unknown) {
    super(message, { code: 'INTERNAL_ERROR', statusCode: 500, details });
  }
}
