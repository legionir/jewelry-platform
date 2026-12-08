/**
 * Identity context — پیاده‌سازی in-memory پورت اعتبارها (تست/توسعه).
 */

import type { Credential } from '../domain/credential.js';
import type { CredentialRepository } from '../application/credentials.js';

/** مخزن in-memory اعتبارها. */
export class InMemoryCredentialRepository implements CredentialRepository {
  private readonly store = new Map<string, Credential>();

  async create(credential: Credential): Promise<Credential> {
    this.store.set(credential.id, credential);
    return credential;
  }

  async findById(id: string): Promise<Credential | null> {
    return this.store.get(id) ?? null;
  }

  async listByUser(userId: string): Promise<Credential[]> {
    return [...this.store.values()].filter((c) => c.userId === userId);
  }

  async update(credential: Credential): Promise<Credential> {
    this.store.set(credential.id, credential);
    return credential;
  }
}
