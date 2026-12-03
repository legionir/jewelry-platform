/**
 * Domain error hierarchy shared across all bounded contexts.
 *
 * Every error carries a stable machine-readable `code` and an HTTP
 * `statusCode` so the presentation layer can map it without string matching.
 */
export class DomainError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(message: string, options: { code: string; statusCode: number; cause?: unknown }) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = new.target.name;
    this.code = options.code;
    this.statusCode = options.statusCode;
  }
}

export class NotFoundError extends DomainError {
  constructor(resource: string, id?: string) {
    const suffix = id === undefined ? '' : `: ${id}`;
    super(`${resource} not found${suffix}`, { code: 'NOT_FOUND', statusCode: 404 });
  }
}

export class ValidationError extends DomainError {
  readonly details: Record<string, string[]> | undefined;

  constructor(message = 'Validation failed', details?: Record<string, string[]>) {
    super(message, { code: 'VALIDATION_ERROR', statusCode: 422 });
    this.details = details;
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Authentication required') {
    super(message, { code: 'UNAUTHORIZED', statusCode: 401 });
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Permission denied') {
    super(message, { code: 'FORBIDDEN', statusCode: 403 });
  }
}

export class ConflictError extends DomainError {
  constructor(message = 'Resource conflict') {
    super(message, { code: 'CONFLICT', statusCode: 409 });
  }
}
