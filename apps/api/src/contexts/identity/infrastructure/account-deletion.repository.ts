import { sql, type Kysely } from 'kysely';
import type { Database } from '@jip/database';
import type { AccountDeletionRepository } from '../application/ports.js';

/** Atomic erasure operation. Business/financial records remain untouched. */
export class KyselyAccountDeletionRepository implements AccountDeletionRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async deleteAndAnonymize(userId: string, now: Date): Promise<'deleted' | 'already_deleted' | 'not_found'> {
    return this.db.transaction().execute(async (trx) => {
      const user = await trx.selectFrom('users').select(['id', 'phone', 'status'])
        .where('id', '=', userId).forUpdate().executeTakeFirst();
      if (!user) return 'not_found';
      if (user.status === 'deleted') return 'already_deleted';
      const replacementPhone = `deleted-${userId}`;
      await trx.updateTable('users').set({ phone: replacementPhone, phone_verified_at: null, status: 'deleted', updated_at: now })
        .where('id', '=', userId).execute();
      await trx.updateTable('sessions').set({ revoked_at: now }).where('user_id', '=', userId)
        .where('revoked_at', 'is', null).execute();
      await trx.updateTable('credentials').set({ revoked_at: now, revoked_reason: 'account_deleted' })
        .where('user_id', '=', userId).where('revoked_at', 'is', null).execute();
      await trx.deleteFrom('otp_challenges').where('phone', '=', user.phone).execute();

      // Set the self-read RLS context on the existing transaction. Do not call
      // withUserScope/withTenant here: both open their own transaction and can
      // escape the atomic account-deletion transaction.
      await sql`select set_config('app.current_user_id', ${userId}, true)`.execute(trx);
      const memberships = await trx.selectFrom('memberships').select('organization_id')
        .where('user_id', '=', userId).execute();
      for (const { organization_id: organizationId } of memberships) {
        await sql`select set_config('app.current_organization_id', ${organizationId}, true)`.execute(trx);
        await trx.updateTable('memberships').set({ status: 'removed', updated_at: now })
          .where('organization_id', '=', organizationId).where('user_id', '=', userId)
          .where('status', '!=', 'removed').execute();
      }
      return 'deleted';
    });
  }
}
