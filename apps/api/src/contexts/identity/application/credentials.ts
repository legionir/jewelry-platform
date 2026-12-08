/**
 * Identity context — use caseهای اعتبار generic.
 */

import { CredentialNotFoundError,
  createCredential,
  generateCredentialSecret,
  rotateCredentialSecret,
  revokeCredential,
  verifyCredentialSecret,
  type Credential,
  type CredentialType,
} from '../domain/credential.js';

/** پورت ذخیره اعتبارها. */
export interface CredentialRepository {
  create(credential: Credential): Promise<Credential>;
  findById(id: string): Promise<Credential | null>;
  listByUser(userId: string): Promise<Credential[]>;
  update(credential: Credential): Promise<Credential>;
}

/** وابستگی‌های مشترک. */
export interface CredentialDeps {
  credentialRepository: CredentialRepository;
  idGenerator: { generate(): string };
}

/** صدور اعتبار جدید؛ secret خام فقط در خروجی برمی‌گردد. */
export async function issueCredentialUseCase(
  deps: CredentialDeps,
  input: { userId: string; type: CredentialType; label?: string | null },
): Promise<{ credential: Credential; secret: string }> {
  const secret = generateCredentialSecret();
  const credential = createCredential({
    id: deps.idGenerator.generate(),
    userId: input.userId,
    type: input.type,
    secret,
    label: input.label ?? null,
  });
  await deps.credentialRepository.create(credential);
  return { credential, secret };
}

/** بررسی اعتبار یک secret. */
export async function verifyCredentialUseCase(
  deps: CredentialDeps,
  input: { id: string; secret: string },
): Promise<{ valid: boolean; userId: string | null }> {
  const credential = await deps.credentialRepository.findById(input.id);
  if (credential === null) return { valid: false, userId: null };
  const valid = verifyCredentialSecret(credential, input.secret);
  return { valid, userId: valid ? credential.userId : null };
}

/** باطل‌سازی اعتبار. */
export async function revokeCredentialUseCase(
  deps: CredentialDeps,
  input: { id: string; userId: string; reason: string },
): Promise<Credential> {
  const credential = await deps.credentialRepository.findById(input.id);
  if (credential === null || credential.userId !== input.userId) {
    throw new CredentialNotFoundError();
  }
  const revoked = revokeCredential(credential, input.reason);
  return deps.credentialRepository.update(revoked);
}

/** چرخش secret اعتبار؛ secret جدید فقط در خروجی برمی‌گردد. */
export async function rotateCredentialUseCase(
  deps: CredentialDeps,
  input: { id: string; userId: string },
): Promise<{ credential: Credential; secret: string }> {
  const credential = await deps.credentialRepository.findById(input.id);
  if (credential === null || credential.userId !== input.userId) {
    throw new CredentialNotFoundError();
  }
  const secret = generateCredentialSecret();
  const rotated = rotateCredentialSecret(credential, secret);
  await deps.credentialRepository.update(rotated);
  return { credential: rotated, secret };
}
