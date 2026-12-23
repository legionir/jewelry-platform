/**
 * Memberships context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند.
 */

import type { Membership } from '../domain/membership.js';
import type { Invitation } from '../domain/invitation.js';
import type {
  InvitationRepository,
  MembershipRepository,
  UserDirectory,
} from '../application/ports.js';

/** repository عضویت در حافظه. */
export class InMemoryMembershipRepository implements MembershipRepository {
  private readonly memberships = new Map<string, Membership>();

  async create(membership: Membership): Promise<Membership> {
    this.memberships.set(membership.id, membership);
    return membership;
  }

  async findById(id: string): Promise<Membership | null> {
    return this.memberships.get(id) ?? null;
  }

  async findByOrganizationAndUser(
    organizationId: string,
    userId: string,
  ): Promise<Membership | null> {
    for (const membership of this.memberships.values()) {
      if (
        membership.organizationId === organizationId &&
        membership.userId === userId
      ) {
        return membership;
      }
    }
    return null;
  }

  async listByOrganization(
    organizationId: string,
    options?: { includeRemoved?: boolean },
  ): Promise<Membership[]> {
    const includeRemoved = options?.includeRemoved === true;
    const result: Membership[] = [];
    for (const membership of this.memberships.values()) {
      if (membership.organizationId !== organizationId) continue;
      if (!includeRemoved && membership.status === 'removed') continue;
      result.push(membership);
    }
    return result.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async listByUser(userId: string): Promise<Membership[]> {
    const result: Membership[] = [];
    for (const membership of this.memberships.values()) {
      if (membership.userId !== userId) continue;
      if (membership.status === 'removed') continue;
      result.push(membership);
    }
    return result.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async update(membership: Membership): Promise<Membership> {
    this.memberships.set(membership.id, membership);
    return membership;
  }

  /** فقط تست: دسترسی مستقیم. */
  get(id: string): Membership | undefined {
    return this.memberships.get(id);
  }
}

/** repository دعوت در حافظه. */
export class InMemoryInvitationRepository implements InvitationRepository {
  private readonly invitations = new Map<string, Invitation>();

  async create(invitation: Invitation): Promise<Invitation> {
    this.invitations.set(invitation.id, invitation);
    return invitation;
  }

  async findById(id: string): Promise<Invitation | null> {
    return this.invitations.get(id) ?? null;
  }

  async findByTokenHash(tokenHash: string): Promise<Invitation | null> {
    for (const invitation of this.invitations.values()) {
      if (invitation.tokenHash === tokenHash) {
        return invitation;
      }
    }
    return null;
  }

  async listByOrganization(
    organizationId: string,
    options?: { pendingOnly?: boolean },
  ): Promise<Invitation[]> {
    const pendingOnly = options?.pendingOnly === true;
    const result: Invitation[] = [];
    for (const invitation of this.invitations.values()) {
      if (invitation.organizationId !== organizationId) continue;
      if (pendingOnly) {
        if (invitation.acceptedAt !== null || invitation.revokedAt !== null) continue;
      }
      result.push(invitation);
    }
    return result.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async update(invitation: Invitation): Promise<Invitation> {
    this.invitations.set(invitation.id, invitation);
    return invitation;
  }

  /** فقط تست. */
  get(id: string): Invitation | undefined {
    return this.invitations.get(id);
  }
}

/**
 * directory کاربر در حافظه (نگاشت شماره → شناسه) برای تست.
 * در production روی جدول users پیاده می‌شود.
 */
export class InMemoryUserDirectory implements UserDirectory {
  private readonly users = new Map<string, string>();

  async findByPhone(phone: string): Promise<{ readonly id: string } | null> {
    const id = this.users.get(phone);
    return id === undefined ? null : { id };
  }

  /** ثبت کاربر برای تست. */
  add(phone: string, id: string): void {
    this.users.set(phone, id);
  }
}

/** تولیدکننده شناسه قطعی برای تست (ترتیبی). */
export function createSequentialIdGenerator(prefix = 'mem-'): {
  generate(): string;
} {
  let counter = 0;
  return {
    generate: () => `${prefix}${(counter += 1)}`,
  };
}
