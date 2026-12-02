/**
 * @jip/database — migration اولیه فاز 3: جداول هویت، سازمان و زیرساخت.
 *
 * اصول:
 * - همه DDLها با `IF NOT EXISTS` تا اجرای مجدد idempotent باشد.
 * - هیچ ورودی کاربر در SQL جایگذاری نمی‌شود؛ همه مقادیر ثابت و تحت کنترل کد هستند.
 * - RLS روی جداول tenant-scoped فعال و policy آن به `app.current_organization_id`
 *   وابسته است که فقط با `SET LOCAL` داخل transaction معتبر است.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '../schema.ts';
import type { Migration } from './runner.ts';

/** شناسه policy RLS برای جداول tenant-scoped. */
const TENANT_POLICY = 'tenant_isolation';

/** جداول tenant-scoped که ستون `organization_id` دارند. */
const TENANT_TABLES = [
  'organization_locations',
  'organization_capabilities',
  'memberships',
  'invitations',
  'audit_events',
  'outbox_messages',
] as const;

export const migration: Migration = {
  name: '001_initial',
  async up(db: Kysely<Database>): Promise<void> {
    await createUsers(db);
    await createOtpChallenges(db);
    await createSessions(db);
    await createOrganizations(db);
    await createOrganizationLocations(db);
    await createOrganizationCapabilities(db);
    await createMemberships(db);
    await createInvitations(db);
    await createAuditEvents(db);
    await createOutboxMessages(db);
    await createInboxMessages(db);
    await createIndexes(db);
    await enableRowLevelSecurity(db);
  },
};

async function createUsers(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('users')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('phone', 'text', (col) => col.notNull())
    .addColumn('phone_verified_at', 'timestamptz')
    .addColumn('status', 'text', (col) =>
      col.notNull().defaultTo('pending_verification'),
    )
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createOtpChallenges(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('otp_challenges')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('phone', 'text', (col) => col.notNull())
    .addColumn('code_hash', 'text', (col) => col.notNull())
    .addColumn('purpose', 'text', (col) => col.notNull())
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('consumed_at', 'timestamptz')
    .addColumn('attempts', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createSessions(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('sessions')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('user_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('refresh_token_hash', 'text', (col) => col.notNull())
    .addColumn('user_agent', 'text')
    .addColumn('ip', 'text')
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createOrganizations(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('organizations')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('slug', 'text', (col) => col.notNull())
    .addColumn('type', 'text', (col) => col.notNull())
    .addColumn('status', 'text', (col) => col.notNull().defaultTo('pending'))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createOrganizationLocations(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('organization_locations')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) =>
      col.notNull().references('organizations.id').onDelete('cascade'),
    )
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('address', 'text')
    .addColumn('city', 'text')
    .addColumn('province', 'text')
    .addColumn('is_primary', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createOrganizationCapabilities(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('organization_capabilities')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) =>
      col.notNull().references('organizations.id').onDelete('cascade'),
    )
    .addColumn('capability', 'text', (col) => col.notNull())
    .addColumn('granted_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createMemberships(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('memberships')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) =>
      col.notNull().references('organizations.id').onDelete('cascade'),
    )
    .addColumn('user_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('role', 'text', (col) => col.notNull().defaultTo('viewer'))
    .addColumn('status', 'text', (col) => col.notNull().defaultTo('invited'))
    .addColumn('invited_by', 'uuid')
    .addColumn('invited_at', 'timestamptz')
    .addColumn('accepted_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('memberships_org_user_unique', ['organization_id', 'user_id'])
    .execute();
}

async function createInvitations(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('invitations')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid', (col) =>
      col.notNull().references('organizations.id').onDelete('cascade'),
    )
    .addColumn('phone', 'text', (col) => col.notNull())
    .addColumn('role', 'text', (col) => col.notNull().defaultTo('viewer'))
    .addColumn('token_hash', 'text', (col) => col.notNull())
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('accepted_at', 'timestamptz')
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('created_by', 'uuid')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createAuditEvents(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('audit_events')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid')
    .addColumn('actor_user_id', 'uuid')
    .addColumn('action', 'text', (col) => col.notNull())
    .addColumn('entity_type', 'text', (col) => col.notNull())
    .addColumn('entity_id', 'text')
    .addColumn('payload', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createOutboxMessages(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('outbox_messages')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('organization_id', 'uuid')
    .addColumn('topic', 'text', (col) => col.notNull())
    .addColumn('payload', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('status', 'text', (col) => col.notNull().defaultTo('pending'))
    .addColumn('attempts', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('available_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('processed_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();
}

async function createInboxMessages(db: Kysely<Database>): Promise<void> {
  await db.schema
    .createTable('inbox_messages')
    .ifNotExists()
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('message_id', 'text', (col) => col.notNull())
    .addColumn('topic', 'text', (col) => col.notNull())
    .addColumn('payload', 'jsonb', (col) => col.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn('processed_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('inbox_messages_message_id_unique', ['message_id'])
    .execute();
}

async function createIndexes(db: Kysely<Database>): Promise<void> {
  // هر index جداگانه اجرا می‌شود تا type inference روی هر builder مستقل بماند.
  await db.schema.createIndex('users_phone_unique_idx').ifNotExists().on('users').column('phone').unique().execute();
  await db.schema.createIndex('otp_challenges_phone_idx').ifNotExists().on('otp_challenges').columns(['phone', 'purpose']).execute();
  await db.schema.createIndex('otp_challenges_expires_at_idx').ifNotExists().on('otp_challenges').column('expires_at').execute();
  await db.schema.createIndex('sessions_user_id_idx').ifNotExists().on('sessions').column('user_id').execute();
  await db.schema.createIndex('sessions_expires_at_idx').ifNotExists().on('sessions').column('expires_at').execute();
  await db.schema.createIndex('organizations_slug_unique_idx').ifNotExists().on('organizations').column('slug').unique().execute();
  await db.schema.createIndex('organizations_status_idx').ifNotExists().on('organizations').column('status').execute();
  await db.schema.createIndex('organization_locations_org_idx').ifNotExists().on('organization_locations').column('organization_id').execute();
  await db.schema.createIndex('organization_capabilities_org_idx').ifNotExists().on('organization_capabilities').column('organization_id').execute();
  await db.schema.createIndex('memberships_org_idx').ifNotExists().on('memberships').column('organization_id').execute();
  await db.schema.createIndex('memberships_user_idx').ifNotExists().on('memberships').column('user_id').execute();
  await db.schema.createIndex('memberships_status_idx').ifNotExists().on('memberships').column('status').execute();
  await db.schema.createIndex('invitations_org_idx').ifNotExists().on('invitations').column('organization_id').execute();
  await db.schema.createIndex('invitations_phone_idx').ifNotExists().on('invitations').column('phone').execute();
  await db.schema.createIndex('invitations_expires_at_idx').ifNotExists().on('invitations').column('expires_at').execute();
  await db.schema.createIndex('audit_events_org_idx').ifNotExists().on('audit_events').column('organization_id').execute();
  await db.schema.createIndex('audit_events_actor_idx').ifNotExists().on('audit_events').column('actor_user_id').execute();
  await db.schema.createIndex('audit_events_created_at_idx').ifNotExists().on('audit_events').column('created_at').execute();
  await db.schema.createIndex('outbox_messages_status_idx').ifNotExists().on('outbox_messages').columns(['status', 'available_at']).execute();
  await db.schema.createIndex('outbox_messages_org_idx').ifNotExists().on('outbox_messages').column('organization_id').execute();
  await db.schema.createIndex('inbox_messages_topic_idx').ifNotExists().on('inbox_messages').column('topic').execute();
}

/**
 * فعال‌سازی RLS روی جداول tenant-scoped.
 *
 * policy فقط ردیف‌هایی را می‌بیند که `organization_id` آن‌ها با
 * `current_setting('app.current_organization_id', true)::uuid` برابر است.
 * پارامتر دوم `true` یعنی اگر تنظیم تعریف نشده باشد NULL برمی‌گردد و
 * نتیجه policy «هیچ ردیفی» خواهد بود (fail-closed).
 */
async function enableRowLevelSecurity(db: Kysely<Database>): Promise<void> {
  for (const table of TENANT_TABLES) {
    await sql`ALTER TABLE IF EXISTS ${sql.id(table)} ENABLE ROW LEVEL SECURITY`.execute(db);
    await sql`ALTER TABLE IF EXISTS ${sql.id(table)} FORCE ROW LEVEL SECURITY`.execute(db);

    await sql`DROP POLICY IF EXISTS ${sql.id(TENANT_POLICY)} ON ${sql.id(table)}`.execute(db);

    await sql`
      CREATE POLICY ${sql.id(TENANT_POLICY)} ON ${sql.id(table)}
      USING (
        organization_id IS NOT NULL
        AND organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid
      )
      WITH CHECK (
        organization_id IS NOT NULL
        AND organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid
      )
    `.execute(db);
  }
}
