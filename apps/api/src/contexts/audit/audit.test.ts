/**
 * Audit context — تست‌های واحد با repositoryهای in-memory.
 *
 * پوشش: ثبت رویداد حسابرسی، خواندن با فیلتر organization_id/action/entity_type، pagination.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryAuditRepository } from './infrastructure/in-memory.repositories.js';
import { recordAudit } from './application/record-audit.js';
import { AuditEventAction } from './domain/audit-event.js';
import type { Clock } from './application/ports.js';

/** ساعت قطعی برای تست. */
function fixedClock(start = new Date('2026-01-01T00:00:00Z')): Clock & { advance(ms: number): void } {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  };
}

/** تولیدکننده شناسه قطعی برای تست. */
function sequentialIdGenerator(prefix = 'audit-'): { generate(): string } {
  let counter = 0;
  return {
    generate: () => `${prefix}${(counter += 1)}`,
  };
}

const ORG = 'org-1';
const ACTOR = 'user-1';

describe('audit — ثبت و خواندن رویداد حسابرسی', () => {
  let repo: InMemoryAuditRepository;
  let clock: Clock & { advance(ms: number): void };
  let idGenerator: { generate(): string };

  beforeEach(() => {
    repo = new InMemoryAuditRepository();
    clock = fixedClock();
    idGenerator = sequentialIdGenerator();
  });

  it('ثبت رویداد حسابرسی با فیلدهای ورودی', async () => {
    const result = await recordAudit(
      {
        auditRepository: repo,
        clock,
        idGenerator,
      },
      {
        organizationId: ORG,
        actorUserId: ACTOR,
        action: AuditEventAction.MemberInvited,
        entityType: 'membership',
        entityId: 'mem-1',
        payload: { phone: '09121234567' },
      },
    );

    expect(result.eventId).toBeDefined();
    expect(result.createdAt).toBeInstanceOf(Date);

    const stored = await repo.findById(result.eventId);
    expect(stored).not.toBeNull();
    expect(stored?.organizationId).toBe(ORG);
    expect(stored?.actorUserId).toBe(ACTOR);
    expect(stored?.action).toBe(AuditEventAction.MemberInvited);
    expect(stored?.entityType).toBe('membership');
    expect(stored?.entityId).toBe('mem-1');
    expect(stored?.payload).toEqual({ phone: '09121234567' });
  });

  it('ثبت رویداد بدون organization_id و actor_user_id (nullable)', async () => {
    const result = await recordAudit(
      {
        auditRepository: repo,
        clock,
        idGenerator,
      },
      {
        action: AuditEventAction.Read,
        entityType: 'audit-event',
        payload: {},
      },
    );

    const stored = await repo.findById(result.eventId);
    expect(stored?.organizationId).toBeNull();
    expect(stored?.actorUserId).toBeNull();
    expect(stored?.entityId).toBeNull();
  });

  it('فهرست با فیلتر organization_id', async () => {
    await recordAudit(
      { auditRepository: repo, clock, idGenerator },
      { organizationId: ORG, action: AuditEventAction.Create, entityType: 'org', payload: {} },
    );
    await recordAudit(
      { auditRepository: repo, clock, idGenerator },
      { organizationId: 'org-2', action: AuditEventAction.Create, entityType: 'org', payload: {} },
    );

    const list = await repo.listByOrganization(ORG);
    expect(list.total).toBe(1);
    expect(list.items).toHaveLength(1);
    expect(list.items[0]?.organizationId).toBe(ORG);
  });

  it('فهرست با فیلتر action و entity_type', async () => {
    await recordAudit(
      { auditRepository: repo, clock, idGenerator },
      { organizationId: ORG, action: AuditEventAction.Create, entityType: 'org', payload: {} },
    );
    await recordAudit(
      { auditRepository: repo, clock, idGenerator },
      { organizationId: ORG, action: AuditEventAction.Update, entityType: 'org', payload: {} },
    );

    const list = await repo.listByOrganization(ORG, {
      action: AuditEventAction.Create,
      entityType: 'org',
    });
    expect(list.total).toBe(1);
    expect(list.items[0]?.action).toBe(AuditEventAction.Create);
  });

  it('pagination limit و offset', async () => {
    for (let i = 0; i < 5; i++) {
      await recordAudit(
        { auditRepository: repo, clock, idGenerator },
        { organizationId: ORG, action: AuditEventAction.Create, entityType: 'org', payload: { i } },
      );
    }

    const page1 = await repo.listByOrganization(ORG, { limit: 2, offset: 0 });
    expect(page1.items).toHaveLength(2);
    expect(page1.total).toBe(5);

    const page2 = await repo.listByOrganization(ORG, { limit: 2, offset: 2 });
    expect(page2.items).toHaveLength(2);
    expect(page2.total).toBe(5);

    const page3 = await repo.listByOrganization(ORG, { limit: 2, offset: 4 });
    expect(page3.items).toHaveLength(1);
    expect(page3.total).toBe(5);
  });

  it('جدیدترین رویداد اول لیست باشد', async () => {
    const first = await recordAudit(
      { auditRepository: repo, clock, idGenerator },
      { organizationId: ORG, action: AuditEventAction.Create, entityType: 'org', payload: { seq: 1 } },
    );
    clock.advance(1000);
    const second = await recordAudit(
      { auditRepository: repo, clock, idGenerator },
      { organizationId: ORG, action: AuditEventAction.Create, entityType: 'org', payload: { seq: 2 } },
    );

    const list = await repo.listByOrganization(ORG);
    expect(list.items[0]?.id).toBe(second.eventId);
    expect(list.items[1]?.id).toBe(first.eventId);
  });
});
