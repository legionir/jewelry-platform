/** Gold-ledger HTTP contract tests via Fastify inject. */
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerGoldLedgerRoutes } from './presentation/gold-ledger.routes.js';
import { InMemoryMetalAccountRepository, InMemoryMetalMovementRepository } from './infrastructure/in-memory.repositories.js';

function build() {
  const app = Fastify();
  const metalAccountRepository = new InMemoryMetalAccountRepository();
  const metalMovementRepository = new InMemoryMetalMovementRepository();
  let id = 0;
  const idGenerator = { generate: () => `route-${++id}` };
  registerGoldLedgerRoutes(app, {
    metalAccountRepository,
    metalMovementRepository,
    idGenerator,
    createMetalAccountDeps: { metalAccountRepository, idGenerator },
  });
  return app;
}

const headers = { 'x-organization-id': 'org-route' };
const openingPayload = {
  direction: 'debit', weightG: '10', fineness: 750, reason: 'opening',
  referenceType: 'manual', postedBy: 'tester',
};

describe('gold-ledger routes', () => {
  it('requires an idempotency key and rejects a header/body mismatch', async () => {
    const app = build();
    const account = await app.inject({ method: 'POST', url: '/metal-accounts', headers, payload: { code: 'gold', name: 'Gold', metal: 'gold', fineness: 750 } });
    const accountId = account.json().data.id as string;

    const missing = await app.inject({ method: 'POST', url: `/metal-accounts/${accountId}/movements`, headers, payload: openingPayload });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');

    const mismatch = await app.inject({
      method: 'POST', url: `/metal-accounts/${accountId}/movements`,
      headers: { ...headers, 'idempotency-key': 'header-key' },
      payload: { ...openingPayload, idempotencyKey: 'body-key' },
    });
    expect(mismatch.statusCode).toBe(400);
    expect(mismatch.json().error.code).toBe('IDEMPOTENCY_KEY_MISMATCH');
    await app.close();
  });

  it('replays an identical movement and rejects an overdraw', async () => {
    const app = build();
    const account = await app.inject({ method: 'POST', url: '/metal-accounts', headers, payload: { code: 'gold', name: 'Gold', metal: 'gold', fineness: 750 } });
    const accountId = account.json().data.id as string;
    const first = await app.inject({
      method: 'POST', url: `/metal-accounts/${accountId}/movements`, headers,
      payload: { ...openingPayload, idempotencyKey: 'opening-1' },
    });
    const replay = await app.inject({
      method: 'POST', url: `/metal-accounts/${accountId}/movements`, headers,
      payload: { ...openingPayload, idempotencyKey: 'opening-1' },
    });
    expect(first.statusCode).toBe(201);
    expect(replay.statusCode).toBe(201);
    expect(replay.json().data.id).toBe(first.json().data.id);

    const overdraw = await app.inject({
      method: 'POST', url: `/metal-accounts/${accountId}/movements`, headers,
      payload: { ...openingPayload, direction: 'credit', weightG: '11', idempotencyKey: 'overdraw-1' },
    });
    expect(overdraw.statusCode).toBe(409);
    expect(overdraw.json().error.code).toBe('INSUFFICIENT_METAL_BALANCE');
    await app.close();
  });
});
