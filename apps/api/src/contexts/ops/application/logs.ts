/**
 * Ops context — use caseهای لاگ ساختاریافته.
 */

import { createLogEntry, LogLevel, isValidLogLevel } from '../domain/log-entry.js';
import { InvalidLogLevelError } from '../domain/errors.js';
import type { LogRepository } from './ports.js';

/** وابستگی‌های use case ثبت لاگ. */
export interface LogDeps {
  readonly logRepository: LogRepository;
}

/** ورودی ثبت لاگ. */
export interface WriteLogInput {
  readonly level: string;
  readonly message: string;
  readonly requestId?: string | null;
  readonly correlationId?: string | null;
  readonly organizationId?: string | null;
  readonly context?: Record<string, unknown>;
}

/** ثبت یک ورود لاگ ساختاریافته. */
export async function writeLogUseCase(
  deps: LogDeps,
  input: WriteLogInput,
): Promise<{ level: string; timestamp: string }> {
  if (!isValidLogLevel(input.level)) {
    throw new InvalidLogLevelError(input.level);
  }
  const entry = createLogEntry({
    level: input.level,
    message: input.message,
    requestId: input.requestId ?? null,
    correlationId: input.correlationId ?? null,
    organizationId: input.organizationId ?? null,
    context: input.context ?? null,
  });
  await deps.logRepository.append(entry);
  return { level: entry.level, timestamp: entry.timestamp };
}

/** خواندن ورودهای اخیر با فیلتر اختیاری سطح. */
export async function listRecentLogsUseCase(
  deps: LogDeps,
  input: { limit: number; level?: string },
): Promise<{ entries: readonly unknown[]; count: number }> {
  let level: string | undefined;
  if (input.level !== undefined) {
    if (!isValidLogLevel(input.level)) {
      throw new InvalidLogLevelError(input.level);
    }
    level = input.level;
  }
  const entries = await deps.logRepository.listRecent(input.limit, level);
  return { entries, count: entries.length };
}

/** سطح‌های مجاز (برای route). */
export const ALLOWED_LOG_LEVELS: readonly string[] = Object.values(LogLevel);
