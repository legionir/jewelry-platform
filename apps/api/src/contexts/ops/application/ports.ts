/**
 * Ops context — پورت‌های application.
 *
 * طبق معماری، application به repository/سرویس از طریق پورت وابسته است و
 * infrastructure پیاده‌سازی in-memory را ارائه می‌کند.
 */

import type { LogEntry } from '../domain/log-entry.js';
import type { Snapshot } from '../domain/backup.js';

/** پورت ذخیره ورودهای لاگ (حلقه-only append). */
export interface LogRepository {
  /** افزودن ورود لاگ (append-only). */
  append(entry: LogEntry): Promise<void>;
  /** فهرست ورودهای اخیر (نزولی بر اساس timestamp). */
  listRecent(limit: number, level?: string): Promise<LogEntry[]>;
  /** تعداد کل ورودها. */
  count(): Promise<number>;
}

/** پورت ذخیره snapshotها. */
export interface SnapshotRepository {
  /** ذخیره snapshot جدید. */
  create(snapshot: Snapshot): Promise<Snapshot>;
  /** خواندن snapshot با شناسه. */
  findById(id: string): Promise<Snapshot | null>;
  /** فهرست snapshotهای موجود (جدیدترین اول). */
  list(limit: number): Promise<Snapshot[]>;
  /** حذف snapshot (housekeeping). */
  delete(id: string): Promise<boolean>;
}

/** پورت ساعت (تست‌پذیری زمان). */
export interface Clock {
  now(): Date;
}

/** پورت تولید شناسه. */
export interface IdGenerator {
  generate(): string;
}

/** مجموعه داده قابل snapshot/restore. */
export interface SnapshotSource {
  /** نام منبع (مثلاً catalog.skus). */
  readonly name: string;
  /** سریال‌سازی داده جاری برای ذخیره. */
  serialize(): unknown;
  /** بازگرداندن داده از snapshot. */
  restore(data: unknown): void;
  /** تعداد entity فعلی (برای sanity-check restore). */
  size(): number;
}
