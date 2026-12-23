import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { InMemoryIdempotencyStore, registerIdempotency } from './idempotency.js';

async function build() {
  const app = Fastify();
  let calls = 0;
  app.addHook('preHandler', async (request) => {
    const h = request.headers['x-test-user'];
    (request as unknown as { user: { id: string } }).user = { id: typeof h === 'string' ? h : 'u1' };
  });
  registerIdempotency(app, { store: new InMemoryIdempotencyStore(600, 100) });
  app.post('/things', async (request, reply) => {
    calls += 1;
    reply.status(201);
    return { id: 'thing-' + calls, echo: request.body ?? null };
  });
  app.get('/things', async () => ({ calls }));
  await app.ready();
  return { app, calls: () => calls };
}

describe('idempotency plugin', () => {
  it('replays the stored response for a repeated Idempotency-Key without re-running the handler', async () => {
    const { app, calls } = await build();
    const headers = { 'idempotency-key': 'pay-0001-abc' };
    const first = await app.inject({ method: 'POST', url: '/things', headers, payload: { amount: 100 } });
    expect(first.statusCode).toBe(201);
    expect(first.json().id).toBe('thing-1');
    const second = await app.inject({ method: 'POST', url: '/things', headers, payload: { amount: 100 } });
    expect(second.statusCode).toBe(201);
    expect(second.json().id).toBe('thing-1');
    expect(second.headers['idempotency-replayed']).toBe('true');
    expect(calls()).toBe(1);
  });

  it('scopes keys per user and per path', async () => {
    const { app, calls } = await build();
    await app.inject({ method: 'POST', url: '/things', headers: { 'idempotency-key': 'key-aaaaaa1', 'x-test-user': 'u1' } });
    await app.inject({ method: 'POST', url: '/things', headers: { 'idempotency-key': 'key-aaaaaa1', 'x-test-user': 'u2' } });
    expect(calls()).toBe(2);
  });

  it('passes through requests without the header and rejects malformed keys', async () => {
    const { app, calls } = await build();
    await app.inject({ method: 'POST', url: '/things' });
    await app.inject({ method: 'POST', url: '/things' });
    expect(calls()).toBe(2);
    const bad = await app.inject({ method: 'POST', url: '/things', headers: { 'idempotency-key': 'x' } });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.code).toBe('INVALID_IDEMPOTENCY_KEY');
  });

  it('does not cache error responses', async () => {
    const app = Fastify();
    let calls = 0;
    registerIdempotency(app, { store: new InMemoryIdempotencyStore() });
    app.post('/fail', async (_req, reply) => {
      calls += 1;
      return reply.status(409).send({ error: { code: 'CONFLICT', message: 'x' } });
    });
    await app.ready();
    const headers = { 'idempotency-key': 'conflict-001' };
    const a = await app.inject({ method: 'POST', url: '/fail', headers });
    const b = await app.inject({ method: 'POST', url: '/fail', headers });
    expect(a.statusCode).toBe(409);
    expect(b.statusCode).toBe(409);
    expect(calls).toBe(2);
  });
});
