/**
 * Identity context — پیاده‌سازی Kysely پورت OtpRepository.
 *
 * فقط هش کد در DB ذخیره می‌شود؛ کد خام هرگز persist نمی‌شود.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '@jip/database';
import type { OtpChallenge, OtpRepository } from '../application/ports.js';

/** نگاشت رکورد DB به مدل لایه application. */
function toDomain(row: {
  id: string;
  phone: string;
  code_hash: string;
  purpose: 'login' | 'invite_accept' | 'phone_change';
  expires_at: Date;
  consumed_at: Date | null;
  attempts: number;
  created_at: Date;
}): OtpChallenge {
  return {
    id: row.id,
    phone: row.phone,
    codeHash: row.code_hash,
    purpose: row.purpose,
    expiresAt: row.expires_at,
    consumedAt: row.consumed_at,
    attempts: row.attempts,
    createdAt: row.created_at,
  };
}

/** ساخت repository OTP روی Kysely. */
export function createKyselyOtpRepository(db: Kysely<Database>): OtpRepository {
  return {
    async create(input): Promise<OtpChallenge> {
      const inserted = await db
        .insertInto('otp_challenges')
        .values({
          id: input.id,
          phone: input.phone,
          code_hash: input.codeHash,
          purpose: 'login',
          expires_at: input.expiresAt,
          consumed_at: null,
          attempts: 0,
          created_at: input.createdAt,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return toDomain(inserted);
    },

    async findActive(phone, purpose, now): Promise<OtpChallenge | null> {
      const row = await db
        .selectFrom('otp_challenges')
        .selectAll()
        .where('phone', '=', phone)
        .where('purpose', '=', purpose as 'login')
        .where('consumed_at', 'is', null)
        .where('expires_at', '>', now)
        .orderBy('created_at', 'desc')
        .executeTakeFirst();
      return row ? toDomain(row) : null;
    },

    async consume(id, now): Promise<void> {
      await db
        .updateTable('otp_challenges')
        .set({ consumed_at: now })
        .where('id', '=', id)
        .where('consumed_at', 'is', null)
        .execute();
    },

    async incrementAttempts(id): Promise<number> {
      const updated = await db
        .updateTable('otp_challenges')
        .set((eb) => ({ attempts: sql<number>`${eb.ref('attempts')} + 1` }))
        .where('id', '=', id)
        .returningAll()
        .executeTakeFirstOrThrow();
      return updated.attempts;
    },

    async deleteById(id): Promise<void> {
      await db.deleteFrom('otp_challenges').where('id', '=', id).execute();
    },

    async deleteForPhone(phone): Promise<void> {
      await db.deleteFrom('otp_challenges').where('phone', '=', phone).execute();
    },

    async countRecent(phone, purpose, since): Promise<number> {
      const rows = await db
        .selectFrom('otp_challenges')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('phone', '=', phone)
        .where('purpose', '=', purpose as 'login')
        .where('created_at', '>=', since)
        .executeTakeFirst();
      return Number(rows?.count ?? 0);
    },
  };
}
