/**
 * Platform-admin — وضعیت ارائه‌دهندگان (SMS/payment/tax/rate).
 * probe خودکار فقط برای quoteهای خواندنی (tax/rate) وصل می‌شود؛
 * بقیه به‌صورت دستی توسط مدیر ثبت می‌شوند تا ارسال واقعی رخ ندهد.
 */
import { InvalidProviderError } from './errors.js';

export const PROVIDER_KINDS = ['sms', 'payment', 'tax', 'rate'] as const;
export type ProviderKind = (typeof PROVIDER_KINDS)[number];

export function isProviderKind(value: string): value is ProviderKind {
  return (PROVIDER_KINDS as readonly string[]).includes(value);
}

export type ProviderStatus = 'unknown' | 'up' | 'degraded' | 'down';

export interface ProviderProbeHistory {
  readonly at: Date;
  readonly ok: boolean;
  readonly latencyMs: number;
  readonly message: string;
}

export interface ProviderRecord {
  readonly kind: ProviderKind;
  status: ProviderStatus;
  latencyMs: number | null;
  message: string | null;
  mode: 'auto' | 'manual';
  readonly history: ProviderProbeHistory[];
  updatedAt: Date;
}

export const MAX_PROVIDER_HISTORY = 20;

export function defaultProviderRecord(kind: ProviderKind, now: Date): ProviderRecord {
  return { kind, status: 'unknown', latencyMs: null, message: null, mode: 'manual', history: [], updatedAt: now };
}

export function setManualProviderStatus(record: ProviderRecord, input: {
  status: ProviderStatus; message?: string | null; now: Date;
}): void {
  if (input.status !== 'up' && input.status !== 'degraded' && input.status !== 'down' && input.status !== 'unknown') {
    throw new InvalidProviderError('وضعیت نامعتبر است.');
  }
  record.status = input.status;
  record.message = input.message ?? null;
  record.latencyMs = null;
  record.mode = 'manual';
  record.updatedAt = input.now;
}

export function recordProbeResult(record: ProviderRecord, input: {
  ok: boolean; latencyMs: number; message: string; now: Date;
}): void {
  if (!Number.isFinite(input.latencyMs) || input.latencyMs < 0 || input.latencyMs > 600000) {
    throw new InvalidProviderError('تاخیر نامعتبر است.');
  }
  record.status = input.ok ? 'up' : 'down';
  record.latencyMs = Math.round(input.latencyMs);
  record.message = input.message.slice(0, 500);
  record.mode = 'auto';
  record.updatedAt = input.now;
  record.history.push({ at: input.now, ok: input.ok, latencyMs: Math.round(input.latencyMs), message: input.message.slice(0, 500) });
  while (record.history.length > MAX_PROVIDER_HISTORY) record.history.shift();
}
