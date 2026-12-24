/**
 * Identity context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند.
 */

import type { User, UserStatus } from '../domain/user.js';
import type { AccountDeletionRepository } from '../application/ports.js';
import type { CredentialRepository } from '../application/credentials.js';
import { revokeCredential } from '../domain/credential.js';
import type { Session } from '../domain/session.js';
import type {
  IdGenerator,
  OtpChallenge,
  OtpRepository,
  SessionRepository,
  UserRepository,
} from '../application/ports.js';

/** repository کاربر در حافظه. */
export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, User>();

  async findByPhone(phone: string): Promise<User | null> {
    for (const user of this.users.values()) {
      if (user.phone === phone) {
        return user;
      }
    }
    return null;
  }

  async findById(id: string): Promise<User | null> {
    return this.users.get(id) ?? null;
  }

  async create(input: {
    id: string;
    phone: string;
    phoneVerifiedAt: Date;
  }): Promise<User> {
    const now = new Date();
    const user: User = {
      id: input.id,
      phone: input.phone,
      status: 'active',
      phoneVerifiedAt: input.phoneVerifiedAt,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return user;
  }

  async anonymize(id: string, replacementPhone: string, now: Date): Promise<User | null> {
    const user = this.users.get(id);
    if (user === undefined) return null;
    const updated: User = { ...user, phone: replacementPhone, status: 'deleted', phoneVerifiedAt: null, updatedAt: now };
    this.users.set(id, updated);
    return updated;
  }

  async updateStatus(id: string, status: UserStatus): Promise<User | null> {
    const user = this.users.get(id);
    if (user === undefined) {
      return null;
    }
    const updated: User = { ...user, status, updatedAt: new Date() };
    this.users.set(id, updated);
    return updated;
  }

  /** فقط تست: دسترسی مستقیم. */
  get(id: string): User | undefined {
    return this.users.get(id);
  }
}

/** repository OTP در حافظه. */
export class InMemoryOtpRepository implements OtpRepository {
  private readonly challenges = new Map<string, OtpChallenge>();

  async create(input: {
    id: string;
    phone: string;
    codeHash: string;
    purpose: string;
    expiresAt: Date;
    createdAt: Date;
  }): Promise<OtpChallenge> {
    const challenge: OtpChallenge = {
      id: input.id,
      phone: input.phone,
      codeHash: input.codeHash,
      purpose: input.purpose,
      expiresAt: input.expiresAt,
      consumedAt: null,
      attempts: 0,
      createdAt: input.createdAt,
    };
    this.challenges.set(challenge.id, challenge);
    return challenge;
  }

  async findActive(phone: string, purpose: string, now: Date): Promise<OtpChallenge | null> {
    let best: OtpChallenge | null = null;
    for (const challenge of this.challenges.values()) {
      if (
        challenge.phone === phone &&
        challenge.purpose === purpose &&
        challenge.consumedAt === null &&
        challenge.expiresAt.getTime() > now.getTime()
      ) {
        if (best === null || challenge.createdAt > best.createdAt) {
          best = challenge;
        }
      }
    }
    return best;
  }

  async consume(id: string, now: Date): Promise<void> {
    const challenge = this.challenges.get(id);
    if (challenge !== undefined && challenge.consumedAt === null) {
      this.challenges.set(id, { ...challenge, consumedAt: now });
    }
  }

  async incrementAttempts(id: string): Promise<number> {
    const challenge = this.challenges.get(id);
    if (challenge === undefined) {
      throw new Error(`otp challenge not found: ${id}`);
    }
    const attempts = challenge.attempts + 1;
    this.challenges.set(id, { ...challenge, attempts });
    return attempts;
  }

  async deleteById(id: string): Promise<void> {
    this.challenges.delete(id);
  }

  async deleteForPhone(phone: string): Promise<void> {
    for (const [id, challenge] of this.challenges) {
      if (challenge.phone === phone) this.challenges.delete(id);
    }
  }

  async countRecent(phone: string, purpose: string, since: Date): Promise<number> {
    let count = 0;
    for (const challenge of this.challenges.values()) {
      if (
        challenge.phone === phone &&
        challenge.purpose === purpose &&
        challenge.createdAt.getTime() >= since.getTime()
      ) {
        count += 1;
      }
    }
    return count;
  }

  /** فقط تست. */
  get(id: string): OtpChallenge | undefined {
    return this.challenges.get(id);
  }
}

/** repository نشست در حافظه. */
export class InMemorySessionRepository implements SessionRepository {
  private readonly sessions = new Map<string, Session>();

  async create(session: Session): Promise<Session> {
    this.sessions.set(session.id, session);
    return session;
  }

  async findByRefreshHash(refreshTokenHash: string): Promise<Session | null> {
    for (const session of this.sessions.values()) {
      if (session.refreshTokenHash === refreshTokenHash) {
        return session;
      }
    }
    return null;
  }

  async rotate(input: { revokedOld: Session; next: Session }): Promise<Session> {
    this.sessions.set(input.revokedOld.id, input.revokedOld);
    this.sessions.set(input.next.id, input.next);
    return input.next;
  }

  async revoke(id: string, now: Date): Promise<void> {
    const session = this.sessions.get(id);
    if (session !== undefined && session.revokedAt === null) {
      this.sessions.set(id, { ...session, revokedAt: now });
    }
  }

  async revokeAllForUser(userId: string, now: Date): Promise<number> {
    let count = 0;
    for (const session of this.sessions.values()) {
      if (session.userId === userId && session.revokedAt === null) {
        this.sessions.set(session.id, { ...session, revokedAt: now });
        count += 1;
      }
    }
    return count;
  }

  /** فقط تست. */
  get(id: string): Session | undefined {
    return this.sessions.get(id);
  }
}

/** تولیدکننده شناسه قطعی برای تست (ترتیبی). */
export function createSequentialIdGenerator(prefix = 'id-'): IdGenerator {
  let counter = 0;
  return {
    generate: () => `${prefix}${(counter += 1)}`,
  };
}


/** In-memory adapter used by tests and local development only. */
export class InMemoryAccountDeletionRepository implements AccountDeletionRepository {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly credentials?: CredentialRepository,
    private readonly otp?: OtpRepository,
  ) {}

  async deleteAndAnonymize(userId: string, now: Date): Promise<'deleted' | 'already_deleted' | 'not_found'> {
    const user = await this.users.findById(userId);
    if (!user) return 'not_found';
    if (user.status === 'deleted') return 'already_deleted';
    await this.users.anonymize(userId, `deleted-${userId}`, now);
    await this.sessions.revokeAllForUser(userId, now);
    await this.otp?.deleteForPhone(user.phone);
    if (this.credentials) {
      for (const credential of await this.credentials.listByUser(userId)) {
        if (credential.revokedAt === null) {
          await this.credentials.update(revokeCredential(credential, 'account_deleted', now));
        }
      }
    }
    return 'deleted';
  }
}
