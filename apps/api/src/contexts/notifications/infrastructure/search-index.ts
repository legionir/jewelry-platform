/**
 * Notifications context — search index (فاز 1: DB-backed، فاز بعدی: اختیاری
 * Meilisearch/Typesense).
 *
 * قرارداد:
 * - `index` یک سند را با شناسهٔ پایدار (id + collection) ثبت/به‌روز می‌کند.
 * - `remove` سند را حذف می‌کند.
 * - `search` با یک عبارت متنی، اسناد منطبق را برمی‌گرداند.
 *
 * استراتژی مستند در `docs/implementation/search-index-strategy.md` آمده است.
 */

/** شناسهٔ یک سند در ایندکس. */
export interface SearchDocumentId {
  readonly collection: string;
  readonly id: string;
}

/** سند قابل جست‌وجو. */
export interface SearchDocument {
  readonly collection: string;
  readonly id: string;
  /** متن قابل جست‌وجو (عنوان + نام + کدها). */
  readonly text: string;
  /** فیلدهای ساختاریافته برای فیلتر (مثلاً tenant). */
  readonly attributes?: Record<string, string | number | boolean | null>;
}

/** نتیجهٔ جست‌وجو. */
export interface SearchHit {
  readonly collection: string;
  readonly id: string;
  /** امتیاز اهمیت (هرچه بزرگ‌تر، مرتبط‌تر). */
  readonly score: number;
}

/** پارامترهای جست‌وجو. */
export interface SearchQuery {
  readonly text: string;
  readonly collections?: readonly string[];
  readonly limit?: number;
  readonly offset?: number;
}

/** پورت ایندکس جست‌وجو. */
export interface SearchIndex {
  /** ثبت یا به‌روزرسانی یک سند. */
  index(document: SearchDocument): Promise<void>;
  /** ثبت گروهی اسناد. */
  upsert(documents: readonly SearchDocument[]): Promise<void>;
  /** حذف سند. */
  remove(collection: string, id: string): Promise<void>;
  /** جست‌وجوی متنی. */
  search(query: SearchQuery): Promise<SearchHit[]>;
}

/** نرمال‌سازی متن جست‌وجو: حروف کوچک و حذف فاصله‌های اضافه. */
export function normalizeSearchText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}
