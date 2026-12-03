/*
 * استخراج/تولید request-id و correlation-id از هدرهای درخواست.
 * هدرها: x-request-id و x-correlation-id.
 */
import { randomUUID } from 'node:crypto';

export const REQUEST_ID_HEADER = 'x-request-id';
export const CORRELATION_HEADER = 'x-correlation-id';

export type HeaderBag = Record<string, string | string[] | undefined>;

/** استخراج request-id از هدرها. */
export function extractRequestId(headers: HeaderBag): string | undefined {
  const value = headers[REQUEST_ID_HEADER];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

/** استخراج correlation-id از هدرها. */
export function extractCorrelationId(headers: HeaderBag): string | undefined {
  const value = headers[CORRELATION_HEADER];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

/** تولید شناسه تصادفی (UUID v4). */
export function generateRequestId(): string {
  return randomUUID();
}

/** حل کردن request-id و correlation-id؛ در صورت عدم وجود، تولید می‌شود. */
export function resolveRequestIds(headers: HeaderBag): { requestId: string; correlationId: string } {
  return {
    requestId: extractRequestId(headers) ?? generateRequestId(),
    correlationId: extractCorrelationId(headers) ?? generateRequestId(),
  };
}
