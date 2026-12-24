/**
 * @jip/api — میدل‌ور idempotency برای درخواست‌های نوشتن (POST/PUT/PATCH).
 *
 * کلاینت می‌تواند هدر `Idempotency-Key` بفرستد. اگر همان کلید برای همان
 * کاربر/سازمان/متد/مسیر در بازه TTL دوباره بیاید، پاسخ ذخیره‌شده (همان کد
 * وضعیت و بدنه) برگردانده می‌شود و handler دوباره اجرا نمی‌شود
 * (هدر پاسخ: `Idempotency-Replayed: true`). درخواست بدون کلید یا با متد
 * غیرنوشتنی بدون تغییر عبور می‌کند.
 *
 * ذخیره‌ساز پیش‌فرض در حافظه با سقف اندازه و پاک‌سازی بر اساس TTL است. برای
 * چند اینستنس در پروداکشن، interface `IdempotencyStore` (ناهمگام) را با
 * RedisIdempotencyStore پیاده کنید و با IDEMPOTENCY_BACKEND=redis به app بدهید.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/** ذخیره‌شده: کد وضعیت و بدنه سریالایزشده (JSON). */
export interface IdempotencyRecord {
  statusCode: number;
  body: string;
  contentType: string | undefined;
  storedAt: number;
}

export interface IdempotencyStore {
  /** خواندن رکورد؛ برای storeهای شبکه‌ای (Redis) ناهمگام است. */
  get(key: string): Promise<IdempotencyRecord | null>;
  set(key: string, record: IdempotencyRecord): Promise<void>;
}

export interface IdempotencyOptions {
  store?: IdempotencyStore;
  /** طول عمر رکورد به ثانیه (پیش‌فرض ۶۰۰ = ۱۰ دقیقه). */
  ttlSeconds?: number;
  /** حداکثر تعداد رکورد در حافظه (پیش‌فرض ۱۰۰۰). */
  maxEntries?: number;
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH']);
const KEY_RE = /^[A-Za-z0-9_.:-]{8,128}$/;

/** ذخیره‌ساز درون‌حافظه‌ای با TTL و LRU ساده. */
export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly entries = new Map<string, IdempotencyRecord>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlSeconds = 600, maxEntries = 1000) {
    this.ttlMs = ttlSeconds * 1000;
    this.maxEntries = maxEntries;
  }

  async get(key: string): Promise<IdempotencyRecord | null> {
    const record = this.entries.get(key);
    if (record === undefined) {
      return null;
    }
    if (Date.now() - record.storedAt > this.ttlMs) {
      this.entries.delete(key);
      return null;
    }
    return record;
  }

  async set(key: string, record: IdempotencyRecord): Promise<void> {
    this.entries.delete(key);
    this.entries.set(key, record);
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.entries.delete(oldest);
    }
  }
}

/** ساخت کلید یکتا از هویت + متد + مسیر + کلید کلاینت. */
export function idempotencyScope(request: FastifyRequest, key: string): string {
  const org = typeof request.headers['x-organization-id'] === 'string' ? request.headers['x-organization-id'] : '-';
  const user = request.user?.id ?? '-';
  const path = (request.url.split('?')[0] ?? request.url);
  return `${org}|${user}|${request.method}|${path}|${key}`;
}

/** ثبت hook idempotency؛ باید قبل از routeها و بعد از auth/access-control سوار شود. */
export function registerIdempotency(app: FastifyInstance, options: IdempotencyOptions = {}): void {
  const ttlSeconds = options.ttlSeconds ?? 600;
  const store = options.store ?? new InMemoryIdempotencyStore(ttlSeconds, options.maxEntries ?? 1000);

  app.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!WRITE_METHODS.has(request.method)) {
      return;
    }
    const raw = request.headers['idempotency-key'];
    const key = Array.isArray(raw) ? raw[0] : raw;
    if (typeof key !== 'string' || key.length === 0) {
      return;
    }
    if (!KEY_RE.test(key)) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_IDEMPOTENCY_KEY',
          message: 'هدر Idempotency-Key باید ۸ تا ۱۲۸ کاراکتر از [A-Za-z0-9_.:-] باشد.',
        },
      });
    }
    const scope = idempotencyScope(request, key);
    const existing = await store.get(scope);
    if (existing !== null) {
      return reply
        .status(existing.statusCode)
        .header('Idempotency-Replayed', 'true')
        .type(existing.contentType ?? 'application/json; charset=utf-8')
        .send(existing.body);
    }
    // فقط پاسخ‌های موفق/دامنه‌ای قابل ذخیره را نگه می‌داریم: 2xx.
    request.idempotencyKey = scope;
    void reply;
  });

  app.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply, payload: unknown) => {
    const scope = request.idempotencyKey;
    if (scope === undefined || payload === undefined || payload === null) {
      return payload;
    }
    request.idempotencyKey = undefined;
    // فقط پاسخ‌های موفق؛ خطاهای گذرا (5xx) باید قابل تلاش دوباره باشند.
    if (reply.statusCode < 200 || reply.statusCode >= 300) {
      return payload;
    }
    let body: string;
    if (typeof payload === 'string') {
      body = payload;
    } else if (Buffer.isBuffer(payload)) {
      body = payload.toString('utf8');
    } else {
      return payload;
    }
    await store.set(scope, {
      statusCode: reply.statusCode,
      body,
      contentType: reply.getHeader('content-type') as string | undefined,
      storedAt: Date.now(),
    });
    return payload;
  });
}

declare module 'fastify' {
  interface FastifyRequest {
    idempotencyKey?: string | undefined;
  }
}
