import { describe, expect, it } from 'vitest';
import type { RedisCommandClient, RedisValue } from '../../../infrastructure/redis-client.js';
import { RedisRateLimiter } from './rate-limit.js';

/** Redis شبیه‌سازی‌شده با همان معنای اسکریپت اتمیک پنجرهٔ ثابت (مشترک بین نمونه‌ها). */
class SharedFakeRedis implements RedisCommandClient {
  readonly counters = new Map<string, { count: number; expiresAt: number }>();
  async command(...args: string[]): Promise<RedisValue> {
    expect(args[0]).toBe('EVAL');
    const key = args[3]!;
    const windowMs = Number(args[4]);
    let entry = this.counters.get(key);
    if (entry === undefined || entry.expiresAt <= Date.now()) {
      entry = { count: 0, expiresAt: Date.now() + windowMs };
      this.counters.set(key, entry);
    }
    entry.count += 1;
    return [entry.count, Math.max(0, entry.expiresAt - Date.now())];
  }
}

describe('RedisRateLimiter — پنجرهٔ مشترک چندنمونه‌ای (0.7)', () => {
  it('دو نمونهٔ مستقل روی یک Redis مشترک، سهمیهٔ یکسان را مصرف می‌کنند', async () => {
    const redis = new SharedFakeRedis();
    const instanceA = new RedisRateLimiter(redis, { max: 3, windowMs: 60_000 });
    const instanceB = new RedisRateLimiter(redis, { max: 3, windowMs: 60_000 });
    const results = [
      await instanceA.check('1.2.3.4'),
      await instanceB.check('1.2.3.4'),
      await instanceA.check('1.2.3.4'),
      await instanceB.check('1.2.3.4'),
    ];
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results[3]!.remaining).toBe(0);
    // IP دیگر شمارندهٔ جدا دارد.
    expect((await instanceA.check('5.6.7.8')).allowed).toBe(true);
  });
});
