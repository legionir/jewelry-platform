/**
 * Network context — تست‌های واحد با repositoryهای in-memory (بدون PostgreSQL).
 *
 * پوشش:
 * - درخواست/پذیرش/رد/لغو رابطه
 * - self-relationship و رابطه تکراری
 * - tenant isolation (سازمان ثالث رکورد را نمی‌بیند)
 * - grant consent فقط توسط مالک داده (NotDataOwnerError)
 * - لغو فوری consent (تست کلیدی): بعد از revokeConsent، hasActiveConsent فوراً false
 * - consent منقضی (expiresAt گذشته) → hasActiveConsent=false
 * - check-access پیش از اشتراک داده
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  InMemoryRelationshipRepository,
  InMemoryConsentRepository,
} from './infrastructure/in-memory.repositories.js';
import { requestRelationship } from './application/request-relationship.js';
import { acceptRelationshipUseCase } from './application/accept-relationship.js';
import { rejectRelationshipUseCase } from './application/reject-relationship.js';
import { revokeRelationshipUseCase } from './application/revoke-relationship.js';
import { listRelationships } from './application/list-relationships.js';
import { grantConsentUseCase } from './application/grant-consent.js';
import { revokeConsentUseCase } from './application/revoke-consent.js';
import { listConsents } from './application/list-consents.js';
import { checkAccess } from './application/check-access.js';
import { createRelationship } from './domain/relationship.js';
import { hasActiveConsent } from './domain/consent.js';
import {
  AlreadyRelatedError,
  ConsentNotFoundError,
  InvalidRelationshipError,
  NotDataOwnerError,
  RelationshipNotFoundError,
  SelfRelationshipError,
} from './domain/errors.js';
import type { Clock, IdGenerator } from './application/ports.js';

const ORG_A = 'org-a';
const ORG_B = 'org-b';
const ORG_C = 'org-c';

/** ساعت قابل کنترل برای تست‌های زمان‌محور. */
class MutableClock implements Clock {
  current: Date;
  constructor(start: string | Date) {
    this.current = typeof start === 'string' ? new Date(start) : new Date(start);
  }
  now(): Date {
    return new Date(this.current);
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

/** تولیدکننده شناسه ترتیبی برای تست. */
function seqIdGenerator(prefix = 'net-'): IdGenerator {
  let counter = 0;
  return {
    generate: () => {
      counter += 1;
      return `${prefix}${counter}`;
    },
  };
}

interface Harness {
  relationshipRepository: InMemoryRelationshipRepository;
  consentRepository: InMemoryConsentRepository;
  clock: MutableClock;
  idGenerator: IdGenerator;
}

function makeHarness(start = '2026-01-01T00:00:00Z'): Harness {
  return {
    relationshipRepository: new InMemoryRelationshipRepository(),
    consentRepository: new InMemoryConsentRepository(),
    clock: new MutableClock(start),
    idGenerator: seqIdGenerator(),
  };
}

/** ساخت رابطه فعال بین A و B از طریق use caseها. */
async function activeRelationship(h: Harness): Promise<string> {
  const requested = await requestRelationship(
    {
      relationshipRepository: h.relationshipRepository,
      idGenerator: h.idGenerator,
      clock: h.clock,
    },
    { fromOrganizationId: ORG_A, toOrganizationId: ORG_B, type: 'supplier', requestedBy: 'user-1' },
  );
  const accepted = await acceptRelationshipUseCase(
    { relationshipRepository: h.relationshipRepository, clock: h.clock },
    { relationshipId: requested.id, organizationId: ORG_B },
  );
  return accepted.id;
}

describe('network — چرخه حیات رابطه', () => {
  let h: Harness;

  beforeEach(() => {
    h = makeHarness();
  });

  it('درخواست رابطه وضعیت pending می‌دهد', async () => {
    const result = await requestRelationship(
      {
        relationshipRepository: h.relationshipRepository,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      { fromOrganizationId: ORG_A, toOrganizationId: ORG_B, type: 'supplier' },
    );
    expect(result.status).toBe('pending');
    expect(result.fromOrganizationId).toBe(ORG_A);
    expect(result.toOrganizationId).toBe(ORG_B);
  });

  it('پذیرش رابطه pending را active می‌کند', async () => {
    const id = await activeRelationship(h);
    const stored = await h.relationshipRepository.findById(id);
    expect(stored?.status).toBe('active');
    expect(stored?.respondedAt).toBeInstanceOf(Date);
  });

  it('رد رابطه pending را rejected می‌کند', async () => {
    const requested = await requestRelationship(
      {
        relationshipRepository: h.relationshipRepository,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      { fromOrganizationId: ORG_A, toOrganizationId: ORG_B, type: 'partner' },
    );
    const rejected = await rejectRelationshipUseCase(
      { relationshipRepository: h.relationshipRepository, clock: h.clock },
      { relationshipId: requested.id, organizationId: ORG_B },
    );
    expect(rejected.status).toBe('rejected');
  });

  it('لغو رابطه active را revoked می‌کند', async () => {
    const id = await activeRelationship(h);
    const revoked = await revokeRelationshipUseCase(
      { relationshipRepository: h.relationshipRepository, clock: h.clock },
      { relationshipId: id, organizationId: ORG_A },
    );
    expect(revoked.status).toBe('revoked');
    expect(revoked.revokedAt).toBeInstanceOf(Date);
  });

  it('رابطه را نمی‌توان دو بار پذیرش کرد', async () => {
    const id = await activeRelationship(h);
    await expect(
      acceptRelationshipUseCase(
        { relationshipRepository: h.relationshipRepository, clock: h.clock },
        { relationshipId: id, organizationId: ORG_B },
      ),
    ).rejects.toBeInstanceOf(InvalidRelationshipError);
  });

  it('رابطه را نمی‌توان پیش از پذیرش لغو کرد', async () => {
    const requested = await requestRelationship(
      {
        relationshipRepository: h.relationshipRepository,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      { fromOrganizationId: ORG_A, toOrganizationId: ORG_B, type: 'supplier' },
    );
    await expect(
      revokeRelationshipUseCase(
        { relationshipRepository: h.relationshipRepository, clock: h.clock },
        { relationshipId: requested.id, organizationId: ORG_A },
      ),
    ).rejects.toBeInstanceOf(InvalidRelationshipError);
  });
});

describe('network — جداسازی مستأجر (tenant isolation)', () => {
  let h: Harness;

  beforeEach(() => {
    h = makeHarness();
  });

  it('سازمان ثالث رابطه را در فهرست خود نمی‌بیند (tenant isolation)', async () => {
    const id = await activeRelationship(h);
    const visible = await h.relationshipRepository.findVisibleById(id, ORG_C);
    expect(visible).toBeNull();
    const list = await h.relationshipRepository.listForOrganization(ORG_C);
    expect(list).toHaveLength(0);
  });

  it('فهرست روابط فقط روابط سازمان جاری را برمی‌گرداند', async () => {
    await activeRelationship(h);
    const list = await listRelationships(
      { relationshipRepository: h.relationshipRepository },
      { organizationId: ORG_A },
    );
    expect(list.items).toHaveLength(1);
    expect(list.items[0].fromOrganizationId).toBe(ORG_A);
  });
});

describe('network — اعتبارسنجی دامنه رابطه', () => {
  it('self-relationship خطا می‌دهد', () => {
    expect(() => createRelationship({
      id: 'rel-1',
      fromOrganizationId: ORG_A,
      toOrganizationId: ORG_A,
      type: 'supplier',
    })).toThrow(SelfRelationshipError);
  });

  it('نوع رابطه نامعتبر خطا می‌دهد', () => {
    expect(() => createRelationship({
      id: 'rel-1',
      fromOrganizationId: ORG_A,
      toOrganizationId: ORG_B,
      type: 'unknown' as never,
    })).toThrow(InvalidRelationshipError);
  });

  it('رابطه تکراری خطا می‌دهد', async () => {
    const h = makeHarness();
    await activeRelationship(h);
    await expect(
      requestRelationship(
        {
          relationshipRepository: h.relationshipRepository,
          idGenerator: h.idGenerator,
          clock: h.clock,
        },
        { fromOrganizationId: ORG_A, toOrganizationId: ORG_B, type: 'customer' },
      ),
    ).rejects.toBeInstanceOf(AlreadyRelatedError);
  });

  it('رابطه یافت‌نشده خطا می‌دهد', async () => {
    const h = makeHarness();
    await expect(
      acceptRelationshipUseCase(
        { relationshipRepository: h.relationshipRepository, clock: h.clock },
        { relationshipId: 'missing', organizationId: ORG_B },
      ),
    ).rejects.toBeInstanceOf(RelationshipNotFoundError);
  });
});

describe('network — موافقت اشتراک داده', () => {
  let h: Harness;

  beforeEach(() => {
    h = makeHarness();
  });

  it('مالک داده consent می‌دهد و مصرف‌کننده می‌تواند دسترسی را بگیرد', async () => {
    const relationshipId = await activeRelationship(h);
    const granted = await grantConsentUseCase(
      {
        relationshipRepository: h.relationshipRepository,
        consentRepository: h.consentRepository,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      {
        relationshipId,
        ownerOrganizationId: ORG_A,
        consumerOrganizationId: ORG_B,
        scope: 'catalog:read',
      },
    );
    expect(granted.scope).toBe('catalog:read');
    const access = await checkAccess(
      {
        relationshipRepository: h.relationshipRepository,
        consentRepository: h.consentRepository,
        clock: h.clock,
      },
      { relationshipId, consumerOrganizationId: ORG_B, scope: 'catalog:read' },
    );
    expect(access.allowed).toBe(true);
  });

  it('غیرمالک consent نمی‌دهد (NotDataOwnerError)', async () => {
    const relationshipId = await activeRelationship(h);
    await expect(
      grantConsentUseCase(
        {
          relationshipRepository: h.relationshipRepository,
          consentRepository: h.consentRepository,
          idGenerator: h.idGenerator,
          clock: h.clock,
        },
        {
          relationshipId,
          ownerOrganizationId: ORG_C,
          consumerOrganizationId: ORG_B,
          scope: 'price:read',
        },
      ),
    ).rejects.toBeInstanceOf(NotDataOwnerError);
  });

  it('لغو فوری consent: بعد از revoke، hasActiveConsent بلافاصله false است', async () => {
    const relationshipId = await activeRelationship(h);
    const granted = await grantConsentUseCase(
      {
        relationshipRepository: h.relationshipRepository,
        consentRepository: h.consentRepository,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      {
        relationshipId,
        ownerOrganizationId: ORG_A,
        consumerOrganizationId: ORG_B,
        scope: 'catalog:read',
      },
    );
    const stored = await h.consentRepository.findById(granted.id);
    expect(stored).not.toBeNull();
    expect(hasActiveConsent(stored as NonNullable<typeof stored>)).toBe(true);

    const revoked = await revokeConsentUseCase(
      { consentRepository: h.consentRepository, clock: h.clock },
      { consentId: granted.id, organizationId: ORG_A },
    );
    expect(revoked.active).toBe(false);

    const after = await h.consentRepository.findById(granted.id);
    expect(after).not.toBeNull();
    expect(hasActiveConsent(after as NonNullable<typeof after>)).toBe(false);
    const access = await checkAccess(
      {
        relationshipRepository: h.relationshipRepository,
        consentRepository: h.consentRepository,
        clock: h.clock,
      },
      { relationshipId, consumerOrganizationId: ORG_B, scope: 'catalog:read' },
    );
    expect(access.allowed).toBe(false);
  });

  it('consent منقضی hasActiveConsent=false می‌دهد', async () => {
    const relationshipId = await activeRelationship(h);
    const granted = await grantConsentUseCase(
      {
        relationshipRepository: h.relationshipRepository,
        consentRepository: h.consentRepository,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      {
        relationshipId,
        ownerOrganizationId: ORG_A,
        consumerOrganizationId: ORG_B,
        scope: 'price:read',
        expiresAt: new Date('2026-01-01T01:00:00Z'),
      },
    );
    h.clock.advance(2 * 60 * 60 * 1000);
    const stored = await h.consentRepository.findById(granted.id);
    expect(stored).not.toBeNull();
    expect(hasActiveConsent(stored as NonNullable<typeof stored>, h.clock.now())).toBe(false);
    const access = await checkAccess(
      {
        relationshipRepository: h.relationshipRepository,
        consentRepository: h.consentRepository,
        clock: h.clock,
      },
      { relationshipId, consumerOrganizationId: ORG_B, scope: 'price:read' },
    );
    expect(access.allowed).toBe(false);
  });

  it('غیرمالک consent را نمی‌توان لغو کند', async () => {
    const relationshipId = await activeRelationship(h);
    const granted = await grantConsentUseCase(
      {
        relationshipRepository: h.relationshipRepository,
        consentRepository: h.consentRepository,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      {
        relationshipId,
        ownerOrganizationId: ORG_A,
        consumerOrganizationId: ORG_B,
        scope: 'contact:read',
      },
    );
    await expect(
      revokeConsentUseCase(
        { consentRepository: h.consentRepository, clock: h.clock },
        { consentId: granted.id, organizationId: ORG_B },
      ),
    ).rejects.toBeInstanceOf(NotDataOwnerError);
  });

  it('فهرست consent مالک را برمی‌گرداند', async () => {
    const relationshipId = await activeRelationship(h);
    const granted = await grantConsentUseCase(
      {
        relationshipRepository: h.relationshipRepository,
        consentRepository: h.consentRepository,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      {
        relationshipId,
        ownerOrganizationId: ORG_A,
        consumerOrganizationId: ORG_B,
        scope: 'catalog:read',
      },
    );
    const listed = await listConsents(
      { consentRepository: h.consentRepository, clock: h.clock },
      { organizationId: ORG_A },
    );
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0].active).toBe(true);
    expect(listed.items[0].consent.id).toBe(granted.id);
  });

  it('consent یافت‌نشده خطا می‌دهد', async () => {
    const h = makeHarness();
    await expect(
      revokeConsentUseCase(
        { consentRepository: h.consentRepository, clock: h.clock },
        { consentId: 'missing', organizationId: ORG_A },
      ),
    ).rejects.toBeInstanceOf(ConsentNotFoundError);
  });
});
