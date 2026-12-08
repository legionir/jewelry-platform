/**
 * Ops context — rate limit ساده per-IP (بدون وابستگی جدید).
 *
 * پنجره ثابت (fixed window) در حافظه؛ برای محیط تک‌نود کافی است. در استقرار
 * چندنود باید با Redis جایگزین شود (یادداشت در docs/runbooks/deploy.md).
 */

/** پیکربندی rate limit. */
export interface RateLimitOptions {
  /** حداکثر درخواست در پنجره. */
  readonly max: number;
  /** طول پنجره به میلی‌ثانیه. */
  readonly windowMs: number;
}

/** نتیجه بررسی. */
export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly limit: number;
  readonly resetAt: string;
}

/** شمارنده per-IP. */
interface Bucket {
  count: number;
  windowStart: number;
}

/** محدودکننده نرخ درخواست per-IP در حافظه. */
export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly options: RateLimitOptions) {}

  /** بررسی و ثبت یک درخواست برای IP داده‌شده. */
  check(ip: string, now: number = Date.now()): RateLimitResult {
    const { max, windowMs } = this.options;
    let bucket = this.buckets.get(ip);
    if (bucket === undefined || now - bucket.windowStart >= windowMs) {
      bucket = { count: 0, windowStart: now };
      this.buckets.set(ip, bucket);
    }
    const allowed = bucket.count < max;
    if (allowed) {
      bucket.count += 1;
    }
    return {
      allowed,
      remaining: Math.max(0, max - bucket.count),
      limit: max,
      resetAt: new Date(bucket.windowStart + windowMs).toISOString(),
    };
  }

  /** پاک‌سازی bucketهای منقضی (برای جلوگیری از رشد حافظه). */
  sweep(now: number = Date.now()): number {
    let removed = 0;
    for (const [ip, bucket] of this.buckets) {
      if (now - bucket.windowStart >= this.options.windowMs) {
        this.buckets.delete(ip);
        removed += 1;
      }
    }
    return removed;
  }

  /** تعداد IPهای ردیابی‌شده (برای تست). */
  get size(): number {
    return this.buckets.size;
  }
}
