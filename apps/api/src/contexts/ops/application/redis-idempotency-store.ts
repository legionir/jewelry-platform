/**
 * ذخیره‌ساز idempotency روی Redis مشترک (1.3).
 *
 * قرارداد `IdempotencyStore` را با متدهای ناهمگام پیاده می‌کند تا چند نمونهٔ
 * API پاسخ ذخیره‌شده را بین خود به اشتراک بگذارند. کلید هر رکورد
 * `idempotency:<scope>` است و TTL آن را خود Redis مدیریت می‌کند.
 */
import type { IdempotencyRecord, IdempotencyStore } from '../../../plugins/idempotency.js';
import type { RedisCommandClient } from '../../../infrastructure/redis-client.js';

export class RedisIdempotencyStore implements IdempotencyStore {
  constructor(
    private readonly redis: RedisCommandClient,
    private readonly ttlSeconds = 600,
    private readonly keyPrefix = 'idempotency:',
  ) {}

  async get(key: string): Promise<IdempotencyRecord | null> {
    const raw = await this.redis.command('GET', `${this.keyPrefix}${key}`);
    if (typeof raw !== 'string') {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<IdempotencyRecord>;
      if (
        typeof parsed.statusCode !== 'number' ||
        typeof parsed.body !== 'string' ||
        typeof parsed.storedAt !== 'number'
      ) {
        return null;
      }
      return {
        statusCode: parsed.statusCode,
        body: parsed.body,
        contentType: typeof parsed.contentType === 'string' ? parsed.contentType : undefined,
        storedAt: parsed.storedAt,
      };
    } catch {
      return null;
    }
  }

  async set(key: string, record: IdempotencyRecord): Promise<void> {
    await this.redis.command(
      'SET',
      `${this.keyPrefix}${key}`,
      JSON.stringify(record),
      'EX',
      String(this.ttlSeconds),
    );
  }
}
