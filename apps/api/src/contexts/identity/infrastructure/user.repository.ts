/**
 * Identity context — پیاده‌سازی Kysely پورت UserRepository.
 *
 * امنیت: هیچ query با string interpolation ورودی کاربر ساخته نمی‌شود؛
 * همه مقادیر به‌صورت پارامتر bind می‌شوند (Kysely query builder).
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import type { User, UserStatus } from '../domain/user.js';
import { createUser } from '../domain/user.js';
import type { UserRepository } from '../application/ports.js';

/** نگاشت وضعیت دامنه به مقدار ستون DB. */
function toDbStatus(status: UserStatus): 'active' | 'suspended' | 'deleted' {
  switch (status) {
    case 'active':
      return 'active';
    case 'blocked':
      return 'suspended';
    case 'deleted':
      return 'deleted';
  }
}

/** نگاشت رکورد DB به entity دامنه. */
function toDomain(row: {
  id: string;
  phone: string;
  status: 'pending_verification' | 'active' | 'suspended' | 'deleted';
  phone_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}): User {
  const domainStatus: UserStatus =
    row.status === 'active'
      ? 'active'
      : row.status === 'suspended'
        ? 'blocked'
        : row.status === 'deleted'
          ? 'deleted'
          : 'blocked';

  return {
    id: row.id,
    phone: row.phone,
    status: domainStatus,
    phoneVerifiedAt: row.phone_verified_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** ساخت repository کاربر روی Kysely. */
export function createKyselyUserRepository(db: Kysely<Database>): UserRepository {
  return {
    async findByPhone(phone: string): Promise<User | null> {
      const row = await db
        .selectFrom('users')
        .selectAll()
        .where('phone', '=', phone)
        .executeTakeFirst();
      return row ? toDomain(row) : null;
    },

    async findById(id: string): Promise<User | null> {
      const row = await db
        .selectFrom('users')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row ? toDomain(row) : null;
    },

    async create(input: {
      id: string;
      phone: string;
      phoneVerifiedAt: Date;
    }): Promise<User> {
      const now = new Date();
      const inserted = await db
        .insertInto('users')
        .values({
          id: input.id,
          phone: input.phone,
          status: 'active',
          phone_verified_at: input.phoneVerifiedAt,
          created_at: now,
          updated_at: now,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return toDomain(inserted);
    },

    async anonymize(id: string, replacementPhone: string, now: Date): Promise<User | null> {
      const updated = await db.updateTable('users').set({
        phone: replacementPhone, phone_verified_at: null, status: 'deleted', updated_at: now,
      }).where('id', '=', id).returningAll().executeTakeFirst();
      return updated ? toDomain(updated) : null;
    },

    async updateStatus(id: string, status: UserStatus): Promise<User | null> {
      const updated = await db
        .updateTable('users')
        .set({
          status: toDbStatus(status),
          updated_at: new Date(),
        })
        .where('id', '=', id)
        .returningAll()
        .executeTakeFirst();
      return updated ? toDomain(updated) : null;
    },
  };
}

/** برای سازگاری با ساخت کاربر دامنه در تست‌ها. */
export { createUser };
