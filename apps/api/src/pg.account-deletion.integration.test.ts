/** PostgreSQL/RLS integration coverage for atomic account erasure. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, destroyDb, migrations, runMigrations, withTenant, type JipDb } from '@jip/database';
import { withUserScope } from './contexts/shared/infrastructure/tenant-db.js';
import { sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { KyselyAccountDeletionRepository } from './contexts/identity/infrastructure/account-deletion.repository.js';

const databaseUrl = process.env.DATABASE_URL;
const describePg = databaseUrl && /^postgres(ql)?:\/\//.test(databaseUrl) ? describe : describe.skip;

describePg('account deletion PostgreSQL RLS', () => {
  let db: JipDb;
  const userId = randomUUID();
  const organizationId = randomUUID();
  const sessionId = randomUUID();
  const credentialId = randomUUID();
  const otpId = randomUUID();
  const phone = `+1555${userId.replaceAll('-', '').slice(0, 10)}`;
  const now = new Date();
  let repository: KyselyAccountDeletionRepository;

  beforeAll(async () => {
    db = createDb({ databaseUrl: databaseUrl as string });
    if (process.env.PG_SKIP_MIGRATIONS !== '1') await runMigrations(db, migrations);
    repository = new KyselyAccountDeletionRepository(db);
    const role = await db.selectNoFrom(sql<string>`current_user`.as('role')).executeTakeFirstOrThrow();
    expect(role.role).toBe('jip_app');

    await db.insertInto('organizations').values({
      id: organizationId, name: 'Deletion test', slug: `del-${organizationId.slice(0, 8)}`,
      type: 'retailer', status: 'active',
    }).execute();
    await db.insertInto('users').values({
      id: userId, phone, phone_verified_at: now, status: 'active', created_at: now, updated_at: now,
    }).execute();
    await db.insertInto('sessions').values({
      id: sessionId, user_id: userId, refresh_token_hash: `hash-${sessionId}`, user_agent: null,
      ip: null, expires_at: new Date(now.getTime() + 60_000), revoked_at: null, created_at: now,
    }).execute();
    await db.insertInto('credentials').values({
      id: credentialId, user_id: userId, type: 'api_key', secret_hash: `hash-${credentialId}`,
      label: 'test', created_at: now, rotated_at: null, revoked_at: null, revoked_reason: null,
    }).execute();
    await db.insertInto('otp_challenges').values({
      id: otpId, phone, code_hash: `hash-${otpId}`, purpose: 'login', expires_at: new Date(now.getTime() + 60_000),
      consumed_at: null, attempts: 0, created_at: now,
    }).execute();
    await withTenant(db, organizationId, async (trx) => {
      await trx.insertInto('memberships').values({
        id: randomUUID(), organization_id: organizationId, user_id: userId, role: 'viewer', status: 'active',
        invited_by: null, invited_at: null, accepted_at: now, created_at: now, updated_at: now,
      }).execute();
    });
  });

  afterAll(async () => { if (db !== undefined) await destroyDb(db); });

  it('anonymizes identity and atomically revokes access', async () => {
    expect(await repository.deleteAndAnonymize(userId, now)).toBe('deleted');
    expect(await repository.deleteAndAnonymize(userId, now)).toBe('already_deleted');
    const user = await db.selectFrom('users').select(['phone', 'phone_verified_at', 'status']).where('id', '=', userId).executeTakeFirstOrThrow();
    expect(user).toMatchObject({ phone: `deleted-${userId}`, phone_verified_at: null, status: 'deleted' });
    expect((await db.selectFrom('sessions').select('revoked_at').where('id', '=', sessionId).executeTakeFirstOrThrow()).revoked_at).not.toBeNull();
    expect(await db.selectFrom('credentials').select('revoked_reason').where('id', '=', credentialId).executeTakeFirstOrThrow()).toMatchObject({ revoked_reason: 'account_deleted' });
    expect(await db.selectFrom('otp_challenges').select('id').where('id', '=', otpId).execute()).toHaveLength(0);
    const memberships = await withUserScope(db, userId, (trx) => trx.selectFrom('memberships').select('status').where('user_id', '=', userId).execute());
    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.status).toBe('removed');
  });
});
