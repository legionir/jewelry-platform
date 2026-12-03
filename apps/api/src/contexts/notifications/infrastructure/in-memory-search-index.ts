/**
 * Notifications context — پیاده‌سازی in-memory پورت SearchIndex.
 *
 * این پیاده‌سازی «مرجع» (reference implementation) قرارداد SearchIndex است و در
 * تست‌ها و در اجرای محلی بدون PostgreSQL استفاده می‌شود. در production،
 * پیاده‌سازی DB-backed (tsvector/tsquery + GIN) جایگزین آن می‌شود؛ رابط
 * هر دو یکسان است تا لایهٔ application بدون تغییر بماند.
 *
 * رتبه‌بندی ساده: تعداد دفعاتی که عبارت در متن سند تکرار شده است. برای
 * جست‌وجوی فارسی، متن با normalizeSearchText یکسان‌سازی می‌شود.
 */

import type {
  SearchDocument,
  SearchHit,
  SearchIndex,
  SearchQuery,
} from './search-index.js';
import { normalizeSearchText } from './search-index.js';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** کلید داخلی یک سند در map. */
function documentKey(collection: string, id: string): string {
  return `${collection}::${id}`;
}

/** ایندکس جست‌وجوی درون‌حافظه‌ای. */
export class InMemorySearchIndex implements SearchIndex {
  private readonly documents = new Map<string, SearchDocument>();

  async index(document: SearchDocument): Promise<void> {
    this.documents.set(documentKey(document.collection, document.id), document);
  }

  async upsert(documents: readonly SearchDocument[]): Promise<void> {
    for (const document of documents) {
      this.documents.set(documentKey(document.collection, document.id), document);
    }
  }

  async remove(collection: string, id: string): Promise<void> {
    this.documents.delete(documentKey(collection, id));
  }

  async search(query: SearchQuery): Promise<SearchHit[]> {
    const needle = normalizeSearchText(query.text);
    const limit = normalizeLimit(query.limit);
    const offset = normalizeOffset(query.offset);
    const collections = query.collections;

    const hits: SearchHit[] = [];
    for (const document of this.documents.values()) {
      if (collections !== undefined && !collections.includes(document.collection)) {
        continue;
      }
      const score = needle.length === 0 ? 1 : countOccurrences(normalizeSearchText(document.text), needle);
      if (score <= 0) {
        continue;
      }
      hits.push({ collection: document.collection, id: document.id, score });
    }

    hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    return hits.slice(offset, offset + limit);
  }

  /** فقط تست: تعداد اسناد ثبت‌شده. */
  get size(): number {
    return this.documents.size;
  }

  /** فقط تست: خواندن یک سند. */
  get(collection: string, id: string): SearchDocument | undefined {
    return this.documents.get(documentKey(collection, id));
  }
}

/** شمارش تعداد دفعاتی که needle در haystack آمده است. */
function countOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) {
    return 0;
  }
  let count = 0;
  let position = haystack.indexOf(needle);
  while (position !== -1) {
    count += 1;
    position = haystack.indexOf(needle, position + needle.length);
  }
  return count;
}

/** نرمال‌سازی limit به بازهٔ 1..100. */
function normalizeLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isInteger(limit) || limit < 1) {
    return DEFAULT_LIMIT;
  }
  return Math.min(limit, MAX_LIMIT);
}

/** نرمال‌سازی offset به عدد صحیح نامنفی. */
function normalizeOffset(offset: number | undefined): number {
  if (offset === undefined || !Number.isInteger(offset) || offset < 0) {
    return 0;
  }
  return offset;
}
