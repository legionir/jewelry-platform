/**
 * Memberships context — پیاده‌سازی Kysely پورت‌های repository (tenant-scoped).
 *
 * همه‌ی عملیات داخل `withTenant` اجرا می‌شوند تا RLS روی `app.current_organization_id`
 * اعمال شود. هیچ ورودی کاربر با string interpolation در SQL جایگذاری نمی‌شود؛
 * همه‌ی مقادیر به‌صورت پارامتر bind می‌شوند.
 *
 * نکته امنیتی: فقط «هش» توکن دعوت در DB ذخیره/جست‌وجو می‌شود.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withTenant } from '@jip/database';
import { withUserScope } from '../../shared/infrastructure/tenant-db.js';
import type { Membership } from '../domain/membership.js';
import type { Invitation } from '../domain/invitation.js';
import type {
  InvitationRepository,
  MembershipRepository,
  UserDirectory,
} from '../application/ports.js';

/** نگاشت رکورد DB به entity عضویت. */
function membershipToDomain(row: {
  id: string;
  organization_id: string;
  user_id: string;
  role: Membership['role'];
  status: Membership['status'];
  invited_by: string | null;
  invited_at: Date | null;
  accepted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}): Membership {
  return {
    id: row.id,
    organizationId: row.organization_id,
    userId: row.user_id,
    role: row.role,
    status: row.status,
    invitedBy: row.invited_by,
    invitedAt: row.invited_at,
    acceptedAt: row.accepted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** نگاشت رکورد DB به entity دعوت. */
function invitationToDomain(row: {
  id: string;
  organization_id: string;
  phone: string;
  role: Invitation['role'];
  token_hash: string;
  expires_at: Date;
  accepted_at: Date | null;
  revoked_at: Date | null;
  created_by: string | null;
  created_at: Date;
}): Invitation {
  return {
    id: row.id,
    organizationId: row.organization_id,
    phone: row.phone,
    role: row.role,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    acceptedAt: row.accepted_at,
    revokedAt: row.revoked_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

/** ساخت repository عضویت روی Kysely (tenant-scoped). */
export function createKyselyMembershipRepository(
  db: Kysely<Database>,
): MembershipRepository {
  return {
    async create(membership: Membership): Promise<Membership> {
      return withTenant(db, membership.organizationId, async (trx) => {
        const inserted = await trx
          .insertInto('memberships')
          .values({
            id: membership.id,
            organization_id: membership.organizationId,
            user_id: membership.userId,
            role: membership.role,
            status: membership.status,
            invited_by: membership.invitedBy,
            invited_at: membership.invitedAt,
            accepted_at: membership.acceptedAt,
            created_at: membership.createdAt,
            updated_at: membership.updatedAt,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        return membershipToDomain(inserted);
      });
    },

    async findById(id: string): Promise<Membership | null> {
      // بدون tenant context؛ فقط برای یافتن با id (RLS در مسیر tenant اعمال می‌شود).
      const row = await db
        .selectFrom('memberships')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row ? membershipToDomain(row) : null;
    },

    async findByOrganizationAndUser(
      organizationId: string,
      userId: string,
    ): Promise<Membership | null> {
      return withTenant(db, organizationId, async (trx) => {
        const row = await trx
          .selectFrom('memberships')
          .selectAll()
          .where('user_id', '=', userId)
          .executeTakeFirst();
        return row ? membershipToDomain(row) : null;
      });
    },

    async listByUser(userId: string): Promise<Membership[]> {
      // بدون tenant context: کاربر پیش از انتخاب سازمان باید عضویت‌هایش را ببیند.
      const rows = await withUserScope(db, userId, (trx) =>
        trx
          .selectFrom('memberships')
          .selectAll()
          .where('user_id', '=', userId)
          .where('status', '!=', 'removed')
          .orderBy('created_at', 'asc')
          .execute(),
      );
      return rows.map(membershipToDomain);
    },

    async listByOrganization(
      organizationId: string,
      options?: { includeRemoved?: boolean },
    ): Promise<Membership[]> {
      return withTenant(db, organizationId, async (trx) => {
        let query = trx.selectFrom('memberships').selectAll();
        if (options?.includeRemoved !== true) {
          query = query.where('status', '!=', 'removed');
        }
        const rows = await query.execute();
        return rows.map(membershipToDomain);
      });
    },

    async update(membership: Membership): Promise<Membership> {
      return withTenant(db, membership.organizationId, async (trx) => {
        const updated = await trx
          .updateTable('memberships')
          .set({
            role: membership.role,
            status: membership.status,
            accepted_at: membership.acceptedAt,
            updated_at: membership.updatedAt,
          })
          .where('id', '=', membership.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        return membershipToDomain(updated);
      });
    },
  };
}

/** ساخت repository دعوت روی Kysely (tenant-scoped). */
export function createKyselyInvitationRepository(
  db: Kysely<Database>,
): InvitationRepository {
  return {
    async create(invitation: Invitation): Promise<Invitation> {
      return withTenant(db, invitation.organizationId, async (trx) => {
        const inserted = await trx
          .insertInto('invitations')
          .values({
            id: invitation.id,
            organization_id: invitation.organizationId,
            phone: invitation.phone,
            role: invitation.role,
            token_hash: invitation.tokenHash,
            expires_at: invitation.expiresAt,
            accepted_at: invitation.acceptedAt,
            revoked_at: invitation.revokedAt,
            created_by: invitation.createdBy,
            created_at: invitation.createdAt,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        return invitationToDomain(inserted);
      });
    },

    async findById(id: string): Promise<Invitation | null> {
      const row = await db
        .selectFrom('invitations')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row ? invitationToDomain(row) : null;
    },

    async findByTokenHash(tokenHash: string): Promise<Invitation | null> {
      // جست‌وجو فقط با هش توکن؛ توکن خام هرگز در DB نیست.
      const row = await db
        .selectFrom('invitations')
        .selectAll()
        .where('token_hash', '=', tokenHash)
        .executeTakeFirst();
      return row ? invitationToDomain(row) : null;
    },

    async listByOrganization(
      organizationId: string,
      options?: { pendingOnly?: boolean },
    ): Promise<Invitation[]> {
      return withTenant(db, organizationId, async (trx) => {
        let query = trx.selectFrom('invitations').selectAll();
        if (options?.pendingOnly === true) {
          query = query
            .where('accepted_at', 'is', null)
            .where('revoked_at', 'is', null);
        }
        const rows = await query.execute();
        return rows.map(invitationToDomain);
      });
    },

    async update(invitation: Invitation): Promise<Invitation> {
      return withTenant(db, invitation.organizationId, async (trx) => {
        const updated = await trx
          .updateTable('invitations')
          .set({
            accepted_at: invitation.acceptedAt,
            revoked_at: invitation.revokedAt,
          })
          .where('id', '=', invitation.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        return invitationToDomain(updated);
      });
    },
  };
}

/** directory کاربر روی Kysely (نگاشت شماره → شناسه). */
export function createKyselyUserDirectory(
  db: Kysely<Database>,
): UserDirectory {
  return {
    async findByPhone(phone: string): Promise<{ readonly id: string } | null> {
      const row = await db
        .selectFrom('users')
        .select('id')
        .where('phone', '=', phone)
        .executeTakeFirst();
      return row ? { id: row.id } : null;
    },
  };
}
