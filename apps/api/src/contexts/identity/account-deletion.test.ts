import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { InMemoryAccountDeletionRepository, InMemoryOtpRepository, InMemorySessionRepository, InMemoryUserRepository } from './infrastructure/in-memory.repositories.js';
import { InMemoryCredentialRepository } from './infrastructure/credential.repository.js';
import { registerIdentityRoutes } from './presentation/identity.routes.js';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { createSession } from './domain/session.js';
import { createCredential } from './domain/credential.js';
import { uuidGenerator } from './application/ports.js';

const userId = 'user-delete-1';
const phone = '09121234567';
const otpSecret = 'test-otp-secret';
const jwtSecret = 'test-jwt-secret-long-enough-for-tests';

describe('DELETE /auth/account', () => {
  it('anonymizes the caller, revokes sessions and credentials, and clears OTP PII', async () => {
    const users = new InMemoryUserRepository();
    const sessions = new InMemorySessionRepository();
    const otp = new InMemoryOtpRepository();
    const credentials = new InMemoryCredentialRepository();
    const now = new Date('2026-12-24T00:00:00Z');
    await users.create({ id: userId, phone, phoneVerifiedAt: now });
    await sessions.create(createSession({ id: 'session-1', userId, refreshToken: 'refresh-secret', createdAt: now }));
    await otp.create({ id: 'otp-1', phone, codeHash: 'hash', purpose: 'login', expiresAt: new Date(now.getTime() + 60_000), createdAt: now });
    await credentials.create(createCredential({ id: 'credential-1', userId, secret: 'credential-secret-123456', type: 'api_key', label: null, createdAt: now }));
    const deletion = new InMemoryAccountDeletionRepository(users, sessions, credentials, otp);
    const app = Fastify({ logger: false });
    registerErrorHandler(app);
    app.addHook('preHandler', async (request) => { request.user = { id: userId, phone }; });
    registerIdentityRoutes(app, {
      otpRepository: otp, userRepository: users, sessionRepository: sessions,
      smsProvider: { sendOtp: async () => undefined }, credentialRepository: credentials,
      accountDeletionRepository: deletion, clock: { now: () => now }, idGenerator: uuidGenerator,
      otpSecret, jwtSecret,
    });
    await app.ready();
    const response = await app.inject({ method: 'DELETE', url: '/auth/account' });
    expect(response.statusCode).toBe(204);
    expect(await users.findById(userId)).toMatchObject({ status: 'deleted', phone: `deleted-${userId}`, phoneVerifiedAt: null });
    expect(await sessions.get('session-1')).toMatchObject({ revokedAt: now });
    expect(await otp.countRecent(phone, 'login', new Date(0))).toBe(0);
    expect(await credentials.listByUser(userId)).toMatchObject([{ revokedAt: now, revokedReason: 'account_deleted' }]);
    await app.close();
  });

  it('fails closed when the request has no authenticated principal', async () => {
    const users = new InMemoryUserRepository();
    const sessions = new InMemorySessionRepository();
    const app = Fastify({ logger: false });
    registerErrorHandler(app);
    registerIdentityRoutes(app, {
      otpRepository: new InMemoryOtpRepository(), userRepository: users, sessionRepository: sessions,
      smsProvider: { sendOtp: async () => undefined }, accountDeletionRepository: new InMemoryAccountDeletionRepository(users, sessions),
      clock: { now: () => new Date() }, idGenerator: uuidGenerator, otpSecret, jwtSecret,
    });
    await app.ready();
    const response = await app.inject({ method: 'DELETE', url: '/auth/account' });
    expect(response.statusCode).toBe(401);
    await app.close();
  });
});
