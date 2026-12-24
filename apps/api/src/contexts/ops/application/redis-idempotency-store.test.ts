import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { RedisIdempotencyStore } from './redis-idempotency-store.js';
import { registerIdempotency } from '../../../plugins/idempotency.js';
import type { RedisCommandClient, RedisValue } from '../../../infrastructure/redis-client.js';

class FakeRedis implements RedisCommandClient {
  readonly commands: string[][] = [];
  private readonly data = new Map<string, string>();

  async command(...args: string[]): Promise<RedisValue> {
    this.commands.push(args);
    if (args[0] === 'GET') return this.data.get(args[1]!) ?? null;
    if (args[0] === 'SET') {
      this.data.set(args[1]!, args[2]!);
      return 'OK';
    }
    return null;
  }
}

const record = { statusCode: 201, body: '{"id":"t1"}', contentType: 'application/json', storedAt: 1 };

describe('RedisIdempotencyStore — store مشترک ناهمگام (1.3)', () => {
  it('رکورد را با SET ... EX <ttl> می‌نویسد و نمونهٔ دیگر همان را می‌خواند', async () => {
    const redis = new FakeRedis();
    const writer = new RedisIdempotencyStore(redis, 900);
    const reader = new RedisIdempotencyStore(redis, 900);
    await writer.set('scope|key', record);
    const setCommand = redis.commands.find((command) => command[0] === 'SET');
    expect(setCommand?.slice(0, 2)).toEqual(['SET', 'idempotency:scope|key']);
    expect(setCommand?.slice(3)).toEqual(['EX', '900']);
    expect(await reader.get('scope|key')).toEqual(record);
  });

  it('کلید غایب یا مقدار خراب را null برمی‌گرداند', async () => {
    const redis = new FakeRedis();
    const store = new RedisIdempotencyStore(redis);
    expect(await store.get('missing')).toBeNull();
    await redis.command('SET', 'idempotency:bad', '{not-json');
    expect(await store.get('bad')).toBeNull();
    await redis.command('SET', 'idempotency:partial', '{"statusCode":201}');
    expect(await store.get('partial')).toBeNull();
  });

  it('پلاگین با store ناهمگام پاسخ دوم را replay می‌کند و handler را دوباره اجرا نمی‌کند', async () => {
    const redis = new FakeRedis();
    const app = Fastify();
    let calls = 0;
    registerIdempotency(app, { store: new RedisIdempotencyStore(redis) });
    app.post('/things', async (_request, reply) => {
      calls += 1;
      reply.status(201);
      return { id: `thing-${calls}` };
    });
    await app.ready();
    const headers = { 'idempotency-key': 'order-key-0001' };
    const first = await app.inject({ method: 'POST', url: '/things', headers });
    const second = await app.inject({ method: 'POST', url: '/things', headers });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    expect(second.json().id).toBe('thing-1');
    expect(second.headers['idempotency-replayed']).toBe('true');
    expect(calls).toBe(1);
    await app.close();
  });
});
