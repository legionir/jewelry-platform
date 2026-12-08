/**
 * Ops context — entity «ورود لاگ ساختاریافته» (JSON logs).
 */

/** سطح‌های لاگ مجاز. */
export const LogLevel = {
  Debug: 'debug',
  Info: 'info',
  Warn: 'warn',
  Error: 'error',
} as const;

export type LogLevel = (typeof LogLevel)[keyof typeof LogLevel];

/** ورود لاگ ساختاریافته. */
export interface LogEntry {
  readonly level: string;
  readonly message: string;
  readonly timestamp: string;
  readonly requestId: string | null;
  readonly correlationId: string | null;
  readonly organizationId: string | null;
  readonly context: Record<string, unknown> | null;
}

/** آیا سطح لاگ معتبر است؟ */
export function isValidLogLevel(level: string): level is LogLevel {
  return Object.values(LogLevel).includes(level as LogLevel);
}

/** ساخت ورود لاگ (نرمال‌سازی و اعتبارسنجی). */
export function createLogEntry(input: {
  level: string;
  message: string;
  requestId?: string | null;
  correlationId?: string | null;
  organizationId?: string | null;
  context?: Record<string, unknown> | null;
}): LogEntry {
  const message = input.message.trim();
  if (message.length === 0) {
    throw new Error('پیام لاگ نمی‌تواند خالی باشد.');
  }
  return {
    level: input.level,
    message,
    timestamp: new Date().toISOString(),
    requestId: input.requestId ?? null,
    correlationId: input.correlationId ?? null,
    organizationId: input.organizationId ?? null,
    context: input.context && Object.keys(input.context).length > 0 ? input.context : null,
  };
}
