/*
 * Helperهای پاسخ استاندارد API.
 * پاسخ موفقیت‌آمیز: { data, meta? }
 * پاسخ خطا: { error: { code, message, details? } }
 */

export interface ApiOkResponse<T> {
  readonly data: T;
  readonly meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly details?: unknown;
  };
}

export type ApiResponse<T> = ApiOkResponse<T> | ApiErrorResponse;

/** پاسخ 200 با داده. */
export function ok<T>(data: T, meta?: Record<string, unknown>): ApiOkResponse<T> {
  return { data, ...(meta !== undefined ? { meta } : {}) };
}

/** پاسخ 201 با داده (ایجاد منبع). */
export function created<T>(data: T, meta?: Record<string, unknown>): ApiOkResponse<T> {
  return ok(data, meta);
}

/** پاسخ 204 بدون بدنه. */
export function noContent(): Record<string, never> {
  return {};
}

/** پاسخ 400. */
export function badRequest(message: string, details?: unknown): ApiErrorResponse {
  return {
    error: {
      code: 'BAD_REQUEST',
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

/** پاسخ 401. */
export function unauthorized(message = 'Authentication required', details?: unknown): ApiErrorResponse {
  return {
    error: {
      code: 'UNAUTHORIZED',
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

/** پاسخ 403. */
export function forbidden(message = 'Permission denied', details?: unknown): ApiErrorResponse {
  return {
    error: {
      code: 'FORBIDDEN',
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

/** پاسخ 404. */
export function notFound(message = 'Resource not found', details?: unknown): ApiErrorResponse {
  return {
    error: {
      code: 'NOT_FOUND',
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

/** پاسخ 409. */
export function conflict(message = 'Resource conflict', details?: unknown): ApiErrorResponse {
  return {
    error: {
      code: 'CONFLICT',
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

/** پاسخ 422 (تأیید نامعتبر). */
export function unprocessable(message = 'Validation failed', details?: unknown): ApiErrorResponse {
  return {
    error: {
      code: 'UNPROCESSABLE_ENTITY',
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

/** پاسخ 500. */
export function internalServerError(message = 'Internal server error', details?: unknown): ApiErrorResponse {
  return {
    error: {
      code: 'INTERNAL_ERROR',
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}
