import { describe, expect, it } from 'vitest';
import {
  issueCredentialUseCase,
  revokeCredentialUseCase,
  rotateCredentialUseCase,
  verifyCredentialUseCase,
} from './application/credentials.js';
import { InMemoryCredentialRepository } from './infrastructure/credential.repository.js';
import { CredentialType } from './domain/credential.js';

const deps = () => ({
  credentialRepository: new InMemoryCredentialRepository(),
  idGenerator: { generate: () => crypto.randomUUID() },
});

describe('identity credentials (DATA_MODEL §2)', () => {
  it('صدور: secret خام فقط یک‌بار برمی‌گردد و هش ذخیره می‌شود', async () => {
    const d = deps();
    const { credential, secret } = await issueCredentialUseCase(d, {
      userId: 'u-1',
      type: CredentialType.ApiKey,
      label: 'ci',
    });
    expect(secret.length).toBeGreaterThanOrEqual(16);
    expect(credential.secretHash).not.toContain(secret);
  });

  it('تأیید: secret درست معتبر و نادرست نامعتبر است', async () => {
    const d = deps();
    const { credential, secret } = await issueCredentialUseCase(d, {
      userId: 'u-1',
      type: CredentialType.Device,
    });
    const ok = await verifyCredentialUseCase(d, { id: credential.id, secret });
    expect(ok).toEqual({ valid: true, userId: 'u-1' });
    const bad = await verifyCredentialUseCase(d, { id: credential.id, secret: 'wrong-secret-value-00' });
    expect(bad.valid).toBe(false);
  });

  it('باطل‌سازی: پس از revoke تأیید ناموفق است', async () => {
    const d = deps();
    const { credential, secret } = await issueCredentialUseCase(d, {
      userId: 'u-1',
      type: CredentialType.Service,
    });
    await revokeCredentialUseCase(d, { id: credential.id, userId: 'u-1', reason: 'leak' });
    const check = await verifyCredentialUseCase(d, { id: credential.id, secret });
    expect(check.valid).toBe(false);
  });

  it('چرخش: secret قدیمی باطل و جدید معتبر است', async () => {
    const d = deps();
    const first = await issueCredentialUseCase(d, { userId: 'u-1', type: CredentialType.ApiKey });
    const second = await rotateCredentialUseCase(d, { id: first.credential.id, userId: 'u-1' });
    expect(second.secret).not.toBe(first.secret);
    const oldCheck = await verifyCredentialUseCase(d, { id: first.credential.id, secret: first.secret });
    expect(oldCheck.valid).toBe(false);
    const newCheck = await verifyCredentialUseCase(d, { id: first.credential.id, secret: second.secret });
    expect(newCheck.valid).toBe(true);
  });
});
