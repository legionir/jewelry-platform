/*
 * نوع صفحه‌بندی و کمک‌کننده ساخت صفحه از آرایه.
 */

export interface Page<T> {
  readonly items: T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

/**
 * ساخت یک صفحه از لیست آیتم‌ها.
 * شماره صفحه و اندازه صفحه از ۱ شروع می‌شوند.
 * شماره صفحه خارج از محدوده به مرز نزدیک‌ترین معتبر بازمی‌گردد.
 */
export function paginate<T>(items: readonly T[], page: number, pageSize: number): Page<T> {
  const total = items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const safePage = totalPages === 0 ? 1 : Math.max(1, Math.min(page, totalPages));
  const start = (safePage - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);

  return {
    items: pageItems,
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
}

/** پیش‌فرض و سقف حد صفحه کرسری. */
export const CURSOR_DEFAULT_LIMIT = 50;
export const CURSOR_MAX_LIMIT = 200;

/** ورودی صفحه‌بندی کرسری؛ هر دو اختیاری‌اند. بدون هیچ‌کدام، همه آیتم‌ها برمی‌گردد. */
export interface CursorPagingInput {
  cursor?: string | undefined;
  limit?: number | undefined;
}

/** خروجی صفحه‌بندی کرسری؛ nextCursor تهی یعنی پایان فهرست. */
export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

/** خطای کرسر نامعتبر (قالب/مقادیر خراب). */
export class InvalidCursorError extends Error {
  readonly code = 'INVALID_CURSOR';
  constructor(message = 'cursor نامعتبر است.') {
    super(message);
    this.name = 'InvalidCursorError';
  }
}

/** موقعیت یک آیتم در ترتیب keyset: createdAt صعودی، سپس id. */
interface CursorPayload {
  c: string;
  i: string;
}

/** رمزگذاری موقعیت (createdAt, id) در کرسر opaque از جنس base64url. */
export function encodeCursor(createdAt: Date, id: string): string {
  const payload: CursorPayload = { c: createdAt.toISOString(), i: id };
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

/** رمزگشایی کرسر؛ روی قالب خراب InvalidCursorError می‌دهد. */
export function decodeCursor(cursor: string): { createdAt: string; id: string } {
  try {
    const json = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('bad shape');
    }
    const { c, i } = parsed as { c?: unknown; i?: unknown };
    if (typeof c !== 'string' || typeof i !== 'string' || Number.isNaN(Date.parse(c))) {
      throw new Error('bad shape');
    }
    return { createdAt: c, id: i };
  } catch {
    throw new InvalidCursorError('cursor نامعتبر است.');
  }
}

/** مقایسه tuple keyset: true یعنی آیتم بعد از کرسر قرار می‌گیرد. */
function isAfterCursor(createdAt: Date, id: string, cursorTime: number, cursorId: string): boolean {
  const time = createdAt.getTime();
  if (time !== cursorTime) {
    return time > cursorTime;
  }
  return id > cursorId;
}

/**
 * صفحه‌بندی کرسری (keyset) روی آرایه.
 *
 * ترتیب پایدار (createdAt صعودی، سپس id) داخل تابع اعمال و آیتم‌های بعد از
 * کرسر برگردانده می‌شوند. بدون ورودی paging رفتار سازگار با قبل حفظ می‌شود:
 * همه آیتم‌ها (مرتب‌شده) با nextCursor برابر null.
 */
export function paginateCursor<T extends { id: string; createdAt: Date }>(
  items: readonly T[],
  paging?: CursorPagingInput | undefined,
): CursorPage<T> {
  const sorted = [...items].sort((a, b) => {
    const timeDiff = a.createdAt.getTime() - b.createdAt.getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    if (a.id === b.id) {
      return 0;
    }
    return a.id < b.id ? -1 : 1;
  });
  if (paging?.cursor === undefined && paging?.limit === undefined) {
    return { items: sorted, nextCursor: null };
  }
  const rawLimit = paging?.limit ?? CURSOR_DEFAULT_LIMIT;
  const safeLimit = Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : CURSOR_DEFAULT_LIMIT;
  const limit = Math.min(Math.max(safeLimit, 1), CURSOR_MAX_LIMIT);
  let start = 0;
  if (paging?.cursor !== undefined) {
    const decoded = decodeCursor(paging.cursor);
    const cursorTime = Date.parse(decoded.createdAt);
    const index = sorted.findIndex((item) => isAfterCursor(item.createdAt, item.id, cursorTime, decoded.id));
    if (index === -1) {
      return { items: [], nextCursor: null };
    }
    start = index;
  }
  const slice = sorted.slice(start, start + limit);
  const last = slice[slice.length - 1];
  const hasMore = last !== undefined && start + slice.length < sorted.length;
  return {
    items: slice,
    nextCursor: hasMore && last !== undefined ? encodeCursor(last.createdAt, last.id) : null,
  };
}

/** سقف limit برای لیست‌های ساده؛ پیش‌فرض ۱۰۰. */
export const LIST_DEFAULT_LIMIT = 100;
export const LIST_MAX_LIMIT = 500;

/**
 * برش اختیاری یک لیست کامل با limit/offset از query.
 * بدون هیچ‌کدام از پارامترها، آرایه بدون تغییر برگردانده می‌شود (سازگاری با کلاینت قبلی)؛
 * مقدار limit بین ۱ و LIST_MAX_LIMIT محدود می‌شود.
 */
export function sliceList<T>(
  items: readonly T[],
  query: { limit?: number | undefined; offset?: number | undefined },
): { items: T[]; total: number; limit: number | null; offset: number; hasMore: boolean } {
  const total = items.length;
  const offset = Math.max(0, query.offset ?? 0);
  if (query.limit === undefined && query.offset === undefined) {
    return { items: [...items], total, limit: null, offset: 0, hasMore: false };
  }
  const limit = Math.min(LIST_MAX_LIMIT, Math.max(1, query.limit ?? LIST_DEFAULT_LIMIT));
  const page = items.slice(offset, offset + limit);
  return { items: page, total, limit, offset, hasMore: offset + page.length < total };
}

/** اسکیمای zod مشترک برای query لیست‌ها (limit/offset اختیاری). */
export const listQueryShape = {
  limit: { type: 'number' as const },
  offset: { type: 'number' as const },
};
