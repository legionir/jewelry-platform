/**
 * Ops context — rate limit ساده per-IP (بدون وابستگی جدید).
 *
 * پنجره ثابت (fixed window) در حافظه؛ برای محیط تک‌نود کافی است. در استقرار
 * چندنود می‌توان با RedisRateLimiter همین قرارداد را روی Redis مشترک اجرا کرد.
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

import type { RedisCommandClient, RedisValue } from '../../../infrastructure/redis-client.js';

/** رابط مشترک محدودکننده (همگام در حافظه یا async روی Redis). */
export interface RateLimiter {
  check(ip: string, now?: number): RateLimitResult | Promise<RateLimitResult>;
}

/** محدودکننده نرخ درخواست per-IP در حافظه. */
export class InMemoryRateLimiter implements RateLimiter {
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

const REDIS_FIXED_WINDOW_SCRIPT = `local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
return {count, ttl}`;

/**
 * محدودکنندهٔ پنجرهٔ ثابت روی Redis؛ همهٔ نمونه‌ها یک شمارندهٔ مشترک دارند (0.7).
 * کلید: `ratelimit:<ip>`.
 */
export class RedisRateLimiter implements RateLimiter {
  constructor(
    private readonly redis: RedisCommandClient,
    private readonly options: RateLimitOptions,
    private readonly keyPrefix = 'ratelimit:',
  ) {}

  async check(ip: string, now: number = Date.now()): Promise<RateLimitResult> {
    const { max, windowMs } = this.options;
    const reply = (await this.redis.command(
      'EVAL',
      REDIS_FIXED_WINDOW_SCRIPT,
      '1',
      `${this.keyPrefix}${ip}`,
      String(windowMs),
    )) as RedisValue[];
    const count = Number(reply[0]);
    const pttl = Math.max(0, Number(reply[1]));
    return {
      allowed: count <= max,
      remaining: Math.max(0, max - count),
      limit: max,
      resetAt: new Date(now + (pttl > 0 ? pttl : windowMs)).toISOString(),
    };
  }
}
