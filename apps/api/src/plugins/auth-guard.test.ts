import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerAuthGuard } from './auth-guard.js';
import { issueAccessToken } from '../contexts/identity/domain/jwt.js';

const SECRET = 'test-secret-that-is-at-least-32-chars-long!!';

function buildApp() {
  const app = Fastify();
  registerAuthGuard(app, { jwtSecret: SECRET });
  app.get('/healthz', async () => ({ status: 'ok' }));
  app.get('/catalog/public', async () => ({ data: [] }));
  app.get('/protected', async (request) => ({ userId: request.user?.id ?? null }));
  return app;
}

function tokenFor(userId: string): string {
  return issueAccessToken({ userId, phone: '09120000000', secret: SECRET }).token;
}

describe('auth guard', () => {
  it('allows public paths without a token', async () => {
    const app = buildApp();
    expect((await app.inject({ method: 'GET', url: '/healthz' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/catalog/public' })).statusCode).toBe(200);
  });

  it('rejects protected paths without a token', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/protected' });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects a malformed or forged token', async () => {
    const app = buildApp();
    const bad = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: 'Bearer not-a-jwt' },
    });
    expect(bad.statusCode).toBe(401);

    const forged = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: 'Bearer ' + tokenFor('u1') + 'x' },
    });
    expect(forged.statusCode).toBe(401);
  });

  it('accepts a valid token and exposes the user id', async () => {
    const app = buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: 'Bearer ' + tokenFor('user-123') },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().userId).toBe('user-123');
  });

  it('rejects an expired token', async () => {
    const app = buildApp();
    const expired = issueAccessToken({
      userId: 'u1',
      phone: '09120000000',
      secret: SECRET,
      now: new Date('2020-01-01T00:00:00.000Z'),
      ttlMs: 1000,
    }).token;
    const res = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: 'Bearer ' + expired },
    });
    expect(res.statusCode).toBe(401);
  });
});
