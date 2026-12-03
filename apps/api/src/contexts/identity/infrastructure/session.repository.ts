/**
 * Identity context — پیاده‌سازی Kysely پورت SessionRepository.
 *
 * فقط هش refresh token در DB ذخیره می‌شود. عملیات rotation در یک transaction
 * انجام می‌شود تا revoke قدیمی و درج جدید اتمیک باشد.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import type { Session } from '../domain/session.js';
import type { SessionRepository } from '../application/ports.js';

/** نگاشت رکورد DB به entity دامنه. */
function toDomain(row: {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  user_agent: string | null;
  ip: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}): Session {
  return {
    id: row.id,
    userId: row.user_id,
    refreshTokenHash: row.refresh_token_hash,
    userAgent: row.user_agent,
    ip: row.ip,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  };
}

/** ساخت repository نشست روی Kysely. */
export function createKyselySessionRepository(db: Kysely<Database>): SessionRepository {
  return {
    async create(session: Session): Promise<Session> {
      const inserted = await db
        .insertInto('sessions')
        .values({
          id: session.id,
          user_id: session.userId,
          refresh_token_hash: session.refreshTokenHash,
          user_agent: session.userAgent,
          ip: session.ip,
          expires_at: session.expiresAt,
          revoked_at: session.revokedAt,
          created_at: session.createdAt,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return toDomain(inserted);
    },

    async findByRefreshHash(refreshTokenHash: string): Promise<Session | null> {
      const row = await db
        .selectFrom('sessions')
        .selectAll()
        .where('refresh_token_hash', '=', refreshTokenHash)
        .executeTakeFirst();
      return row ? toDomain(row) : null;
    },

    async rotate(input: { revokedOld: Session; next: Session }): Promise<Session> {
      return db.transaction().execute(async (trx) => {
        await trx
          .updateTable('sessions')
          .set({ revoked_at: input.revokedOld.revokedAt })
          .where('id', '=', input.revokedOld.id)
          .execute();

        const inserted = await trx
          .insertInto('sessions')
          .values({
            id: input.next.id,
            user_id: input.next.userId,
            refresh_token_hash: input.next.refreshTokenHash,
            user_agent: input.next.userAgent,
            ip: input.next.ip,
            expires_at: input.next.expiresAt,
            revoked_at: input.next.revokedAt,
            created_at: input.next.createdAt,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        return toDomain(inserted);
      });
    },

    async revoke(id: string, now: Date): Promise<void> {
      await db
        .updateTable('sessions')
        .set({ revoked_at: now })
        .where('id', '=', id)
        .where('revoked_at', 'is', null)
        .execute();
    },

    async revokeAllForUser(userId: string, now: Date): Promise<number> {
      const updated = await db
        .updateTable('sessions')
        .set({ revoked_at: now })
        .where('user_id', '=', userId)
        .where('revoked_at', 'is', null)
        .returningAll()
        .execute();
      return updated.length;
    },
  };
}
