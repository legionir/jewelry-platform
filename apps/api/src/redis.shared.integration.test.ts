import { describe, expect, it } from 'vitest';
import { RedisConnection } from './infrastructure/redis-client.js';
import { RedisRateLimiter } from './contexts/ops/application/rate-limit.js';

const redisUrl = process.env.REDIS_URL;

/** اگر REDIS_URL تنظیم نباشد (اجرای unit محلی) skip می‌شود؛ در CI با سرویس Redis اجرا می‌شود. */
describe.skipIf(!redisUrl)('RedisRateLimiter روی Redis واقعی — سهمیهٔ مشترک چندنمونه‌ای (0.7)', () => {
  it('دو اتصال مستقل مثل دو نمونهٔ API، یک شمارندهٔ مشترک را مصرف می‌کنند', async () => {
    const connectionA = await RedisConnection.connect(redisUrl!);
    const connectionB = await RedisConnection.connect(redisUrl!);
    const ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
    const key = `ratelimit:${ip}`;
    try {
      const options = { max: 3, windowMs: 60_000 };
      const limiterA = new RedisRateLimiter(connectionA, options);
      const limiterB = new RedisRateLimiter(connectionB, options);
      const results = [
        await limiterA.check(ip),
        await limiterB.check(ip),
        await limiterA.check(ip),
        await limiterB.check(ip),
      ];
      expect(results.map((result) => result.allowed)).toEqual([true, true, true, false]);
      expect(results[3]!.remaining).toBe(0);
      // IP دیگر شمارندهٔ مستقل دارد.
      const other = new RedisRateLimiter(connectionB, { max: 1, windowMs: 60_000 });
      const otherIp = `${ip}-other`;
      expect((await other.check(otherIp)).allowed).toBe(true);
      expect((await other.check(otherIp)).allowed).toBe(false);
      await connectionA.command('DEL', `${key}-other`);
    } finally {
      await connectionA.command('DEL', key).catch(() => undefined);
      connectionA.close();
      connectionB.close();
    }
  }, 15_000);
});
