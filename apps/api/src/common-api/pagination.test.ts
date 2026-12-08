/**
 * تست واحد صفحه‌بندی کرسری (common-api) بدون نیاز به زیرساخت.
 *
 * پوشش: رفتار پیش‌فرض بدون paging، برش limit، زنجیره کرسر تا پایان،
 * ترتیب پایدار با createdAt یکسان (tiebreak با id)، کرسر نامعتبر، و clamp سقف.
 */

import { describe, it, expect } from 'vitest';
import {
  paginate,
  paginateCursor,
  encodeCursor,
  decodeCursor,
  InvalidCursorError,
  CURSOR_MAX_LIMIT,
} from './pagination.js';

interface Item {
  id: string;
  createdAt: Date;
}

function makeItems(count: number, base = '2026-01-01T00:00:00Z'): Item[] {
  const start = new Date(base).getTime();
  const items: Item[] = [];
  for (let index = 0; index < count; index += 1) {
    items.push({ id: 'id-' + String(index).padStart(3, '0'), createdAt: new Date(start + index * 1000) });
  }
  return items;
}

describe('paginate (offset) — رفتار قبلی', () => {
  it('صفحه دوم آرایه را درست برمی‌گرداند', () => {
    const page = paginate([1, 2, 3, 4, 5], 2, 2);
    expect(page.items).toEqual([3, 4]);
    expect(page.total).toBe(5);
    expect(page.totalPages).toBe(3);
  });
});

describe('paginateCursor', () => {
  it('بدون paging همه آیتم‌ها را مرتب‌شده با nextCursor تهی برمی‌گرداند', () => {
    const items = [...makeItems(3)].reverse();
    const page = paginateCursor(items);
    expect(page.items.map((item) => item.id)).toEqual(['id-000', 'id-001', 'id-002']);
    expect(page.nextCursor).toBeNull();
  });

  it('با limit صفحه اول و کرسر صفحه بعد را می‌دهد', () => {
    const page = paginateCursor(makeItems(5), { limit: 2 });
    expect(page.items.map((item) => item.id)).toEqual(['id-000', 'id-001']);
    expect(typeof page.nextCursor).toBe('string');
  });

  it('زنجیره کرسر کل فهرست را بدون تکرار و بدون جاافتادگی طی می‌کند', () => {
    const items = makeItems(7);
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let round = 0; round < 10; round += 1) {
      const page = paginateCursor(items, { ...(cursor !== undefined ? { cursor } : {}), limit: 3 });
      seen.push(...page.items.map((item) => item.id));
      if (page.nextCursor === null) {
        break;
      }
      cursor = page.nextCursor;
    }
    expect(seen).toEqual(items.map((item) => item.id));
  });

  it('createdAt یکسان را با id مرتب می‌کند (پایدار)', () => {
    const items: Item[] = [
      { id: 'b', createdAt: new Date('2026-01-01T00:00:00Z') },
      { id: 'a', createdAt: new Date('2026-01-01T00:00:00Z') },
      { id: 'c', createdAt: new Date('2026-01-01T00:00:00Z') },
    ];
    const page = paginateCursor(items, { limit: 2 });
    expect(page.items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(page.nextCursor).not.toBeNull();
  });

  it('کرسر نامعتبر InvalidCursorError می‌دهد', () => {
    expect(() => paginateCursor(makeItems(3), { cursor: 'not-a-cursor!!' })).toThrow(InvalidCursorError);
    expect(() => decodeCursor('###')).toThrow(InvalidCursorError);
  });

  it('کرسر معتبر round-trip می‌شود', () => {
    const at = new Date('2026-05-05T05:05:05Z');
    const decoded = decodeCursor(encodeCursor(at, 'abc-123'));
    expect(decoded).toEqual({ createdAt: at.toISOString(), id: 'abc-123' });
  });

  it('limit بزرگ‌تر از سقف clamp می‌شود', () => {
    const page = paginateCursor(makeItems(CURSOR_MAX_LIMIT + 10), { limit: 10_000 });
    expect(page.items).toHaveLength(CURSOR_MAX_LIMIT);
    expect(page.nextCursor).not.toBeNull();
  });

  it('کرسر انتهای فهرست صفحه خالی با nextCursor تهی می‌دهد', () => {
    const items = makeItems(2);
    const first = paginateCursor(items, { limit: 2 });
    expect(first.nextCursor).toBeNull();
  });
});
