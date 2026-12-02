import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

/** ساختار پاسخ خطای یکسان برای همه endpointها. */
export interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/** کدهای خطای دامنه‌ای که در contextهای بعدی (P3.4+) پرتاب می‌شوند. */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

function mapZodError(error: ZodError): ErrorResponseBody {
  return {
    error: {
      code: 'VALIDATION_ERROR',
      message: 'درخواست نامعتبر است.',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    },
  };
}

function mapDomainError(error: DomainError): ErrorResponseBody {
  return {
    error: {
      code: error.code,
      message: error.message,
      ...(error.details !== undefined ? { details: error.details } : {}),
    },
  };
}

function mapFastifyError(error: FastifyError): ErrorResponseBody {
  const code = error.code ?? 'INTERNAL_ERROR';
  return {
    error: {
      code,
      message: error.statusCode && error.statusCode < 500
        ? error.message
        : 'خطای داخلی سرور.',
    },
  };
}

/** ثبت error handler سراسری روی instance. */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    let statusCode: number;
    let body: ErrorResponseBody;

    if (error instanceof ZodError) {
      statusCode = 400;
      body = mapZodError(error);
    } else if (error instanceof DomainError) {
      statusCode = error.statusCode;
      body = mapDomainError(error);
    } else if (typeof (error as FastifyError).statusCode === 'number') {
      const fastifyError = error as FastifyError;
      statusCode = fastifyError.statusCode as number;
      body = mapFastifyError(fastifyError);
    } else {
      statusCode = 500;
      body = { error: { code: 'INTERNAL_ERROR', message: 'خطای داخلی سرور.' } };
    }

    const isProduction = process.env.NODE_ENV === 'production';
    const logMethod = statusCode >= 500 ? 'error' : 'warn';
    const errForLog = isProduction
      ? new Error(error instanceof Error ? error.message : 'internal error')
      : error;
    request.log[logMethod](
      {
        err: errForLog,
        statusCode,
      },
      error instanceof Error ? error.message : 'unknown error',
    );

    void reply.status(statusCode).send(body);
  });
}
