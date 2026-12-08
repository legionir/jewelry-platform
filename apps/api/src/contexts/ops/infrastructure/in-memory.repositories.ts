/**
 * Ops context — پیاده‌سازی in-memory پورت‌های repository.
 */

import type { LogEntry } from '../domain/log-entry.js';
import type { Snapshot } from '../domain/backup.js';
import type {
  LogRepository,
  SnapshotRepository,
  Clock,
  IdGenerator,
} from '../application/ports.js';

/** repository ورودهای لاگ در حافظه (append-only با سقف). */
export class InMemoryLogRepository implements LogRepository {
  private readonly entries: LogEntry[] = [];

  constructor(private readonly capacity = 1000) {}

  async append(entry: LogEntry): Promise<void> {
    this.entries.push(entry);
    if (this.entries.length > this.capacity) {
      this.entries.splice(0, this.entries.length - this.capacity);
    }
  }

  async listRecent(limit: number, level?: string): Promise<LogEntry[]> {
    const filtered = level
      ? this.entries.filter((entry) => entry.level === level)
      : this.entries;
    return filtered.slice(-limit).reverse();
  }

  async count(): Promise<number> {
    return this.entries.length;
  }
}

/** repository snapshotها در حافظه. */
export class InMemorySnapshotRepository implements SnapshotRepository {
  private readonly snapshots = new Map<string, Snapshot>();

  async create(snapshot: Snapshot): Promise<Snapshot> {
    this.snapshots.set(snapshot.id, snapshot);
    return snapshot;
  }

  async findById(id: string): Promise<Snapshot | null> {
    return this.snapshots.get(id) ?? null;
  }

  async list(limit: number): Promise<Snapshot[]> {
    return [...this.snapshots.values()]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async delete(id: string): Promise<boolean> {
    return this.snapshots.delete(id);
  }
}

/** ساعت سیستم (تست‌پذیر). */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/** ساعت ثابت برای تست. */
export class FixedClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return this.current;
  }

  set(date: Date): void {
    this.current = date;
  }
}

/** تولیدکننده شناسه ترتیبی قابل پیش‌بینی. */
export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  constructor(private readonly prefix = 'ops') {}

  generate(): string {
    this.counter += 1;
    return `${this.prefix}-${this.counter.toString().padStart(4, '0')}`;
  }
}
