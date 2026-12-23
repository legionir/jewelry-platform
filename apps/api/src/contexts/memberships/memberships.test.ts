/**
 * Memberships context — تست‌های واحد با repositoryهای in-memory.
 *
 * پوشش: جریان کامل invite→accept، توکن نامعتبر/منقضی، عضو تکراری، تغییر نقش،
 * حذف owner، و RBAC (viewer اجازه member:invite ندارد).
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  InMemoryMembershipRepository,
  InMemoryInvitationRepository,
  InMemoryUserDirectory,
  createSequentialIdGenerator,
} from './infrastructure/in-memory.repositories.js';
import { inviteMember } from './application/invite-member.js';
import { acceptInvitation } from './application/accept-invitation.js';
import { revokeInvitation } from './application/revoke-invitation.js';
import { listInvitations } from './application/list-invitations.js';
import { listMembers } from './application/list-members.js';
import { changeMemberRole } from './application/change-role.js';
import { removeMember } from './application/remove-member.js';
import {
  MembershipRole,
  MembershipStatus,
  createMembership,
} from './domain/membership.js';
import {
  AlreadyMemberError,
  CannotRemoveOwnerError,
  InsufficientRoleError,
  InvitationExpiredError,
  InvitationNotFoundError,
} from './domain/errors.js';
import { hasPermission, Permission } from './domain/rbac.js';
import type { Clock } from './application/ports.js';

/** ساعت قطعی برای تست. */
function fixedClock(start = new Date('2026-01-01T00:00:00Z')): Clock {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  } as Clock & { advance(ms: number): void };
}

/** فرستنده‌ی دعوت (owner) و سازمان تست. */
const ORG = 'org-1';
const OWNER = 'user-owner';
const NEW_PHONE = '09121234567';
const NEW_USER = 'user-new';

/** فرستنده‌ی پیامک ساختگی برای تست. */
function fakeSmsSender() {
  const sent: { phone: string; token: string; organizationId: string }[] = [];
  return {
    sendInvitation: async (
      phone: string,
      token: string,
      organizationId: string,
    ): Promise<void> => {
      sent.push({ phone, token, organizationId });
    },
    get last() {
      return sent[sent.length - 1];
    },
  };
}

/** ساخت context تست با وابستگی‌های in-memory. */
function buildContext() {
  const membershipRepository = new InMemoryMembershipRepository();
  const invitationRepository = new InMemoryInvitationRepository();
  const userDirectory = new InMemoryUserDirectory();
  const smsSender = fakeSmsSender();
  const clock = fixedClock();
  const idGenerator = createSequentialIdGenerator();

  // owner سازمان به‌صورت عضو فعال ثبت می‌شود.
  membershipRepository.create(
    createMembership({
      id: 'mem-owner',
      organizationId: ORG,
      userId: OWNER,
      role: MembershipRole.Owner,
      status: MembershipStatus.Active,
      createdAt: clock.now(),
    }),
  );

  return {
    membershipRepository,
    invitationRepository,
    userDirectory,
    smsSender,
    clock,
    idGenerator,
  };
}

type Ctx = ReturnType<typeof buildContext>;

/** اجرای invite با context تست. */
function invite(ctx: Ctx, role: MembershipRole = MembershipRole.Viewer) {
  return inviteMember(
    {
      membershipRepository: ctx.membershipRepository,
      invitationRepository: ctx.invitationRepository,
      userDirectory: ctx.userDirectory,
      smsSender: ctx.smsSender,
      clock: ctx.clock,
      idGenerator: ctx.idGenerator,
    },
    {
      organizationId: ORG,
      requesterUserId: OWNER,
      phone: NEW_PHONE,
      role,
    },
  );
}

describe('memberships — جریان دعوت و پذیرش', () => {
  let ctx: Ctx;

  beforeEach(() => {
    ctx = buildContext();
  });

  it('invite→accept جریان کامل: عضو فعال با نقش دعوت ساخته می‌شود', async () => {
    const invited = await invite(ctx, MembershipRole.Manager);

    // توکن خام فقط یک‌بار در پاسخ و در پیامک است.
    expect(invited.token.length).toBeGreaterThan(20);
    expect(ctx.smsSender.last?.phone).toBe(NEW_PHONE);
    // فقط هش در repository ذخیره شده است.
    const stored = ctx.invitationRepository.get(invited.invitationId);
    expect(stored).not.toBeNull();
    expect(stored?.tokenHash).not.toBe(invited.token);
    expect(stored?.tokenHash).toHaveLength(64);

    const accepted = await acceptInvitation(
      {
        membershipRepository: ctx.membershipRepository,
        invitationRepository: ctx.invitationRepository,
        clock: ctx.clock,
        idGenerator: ctx.idGenerator,
      },
      { token: invited.token, userId: NEW_USER },
    );

    expect(accepted.organizationId).toBe(ORG);
    expect(accepted.role).toBe(MembershipRole.Manager);

    const members = await listMembers(
      { membershipRepository: ctx.membershipRepository },
      { organizationId: ORG, requesterUserId: OWNER },
    );
    expect(members.items).toHaveLength(2);
    const added = members.items.find((m) => m.userId === NEW_USER);
    expect(added?.role).toBe(MembershipRole.Manager);
    expect(added?.status).toBe(MembershipStatus.Active);
  });

  it('توکن نامعتبر خطا می‌دهد', async () => {
    await invite(ctx);
    await expect(
      acceptInvitation(
        {
          membershipRepository: ctx.membershipRepository,
          invitationRepository: ctx.invitationRepository,
          clock: ctx.clock,
          idGenerator: ctx.idGenerator,
        },
        { token: 'not-a-real-token-value-1234', userId: NEW_USER },
      ),
    ).rejects.toThrow(InvitationNotFoundError);
  });

  it('دعوت منقضی خطا می‌دهد', async () => {
    const invited = await invite(ctx);
    // ۸ روز جلو می‌رویم (بیش از TTL ۷ روزه).
    (ctx.clock as Clock & { advance(ms: number): void }).advance(
      8 * 24 * 60 * 60 * 1000,
    );
    await expect(
      acceptInvitation(
        {
          membershipRepository: ctx.membershipRepository,
          invitationRepository: ctx.invitationRepository,
          clock: ctx.clock,
          idGenerator: ctx.idGenerator,
        },
        { token: invited.token, userId: NEW_USER },
      ),
    ).rejects.toThrow(InvitationExpiredError);
  });

  it('دعوت باطل‌شده قابل پذیرش نیست', async () => {
    const invited = await invite(ctx);
    await revokeInvitation(
      {
        membershipRepository: ctx.membershipRepository,
        invitationRepository: ctx.invitationRepository,
        clock: ctx.clock,
      },
      {
        organizationId: ORG,
        requesterUserId: OWNER,
        invitationId: invited.invitationId,
      },
    );
    await expect(
      acceptInvitation(
        {
          membershipRepository: ctx.membershipRepository,
          invitationRepository: ctx.invitationRepository,
          clock: ctx.clock,
          idGenerator: ctx.idGenerator,
        },
        { token: invited.token, userId: NEW_USER },
      ),
    ).rejects.toThrow(/باطل/);
  });

  it('عضو تکراری خطا می‌دهد (دعوت شماره‌ی عضو فعال)', async () => {
    ctx.userDirectory.add(NEW_PHONE, NEW_USER);
    ctx.membershipRepository.create(
      createMembership({
        id: 'mem-existing',
        organizationId: ORG,
        userId: NEW_USER,
        role: MembershipRole.Viewer,
        status: MembershipStatus.Active,
        createdAt: ctx.clock.now(),
      }),
    );
    await expect(invite(ctx)).rejects.toThrow(AlreadyMemberError);
  });

  it('فهرست دعوت‌ها pendingOnly فقط در انتظارها را برمی‌گرداند', async () => {
    const invited = await invite(ctx);
    let list = await listInvitations(
      {
        membershipRepository: ctx.membershipRepository,
        invitationRepository: ctx.invitationRepository,
        clock: ctx.clock,
      },
      { organizationId: ORG, requesterUserId: OWNER, pendingOnly: true },
    );
    expect(list.items).toHaveLength(1);
    expect(list.items[0]?.pending).toBe(true);

    await acceptInvitation(
      {
        membershipRepository: ctx.membershipRepository,
        invitationRepository: ctx.invitationRepository,
        clock: ctx.clock,
        idGenerator: ctx.idGenerator,
      },
      { token: invited.token, userId: NEW_USER },
    );

    list = await listInvitations(
      {
        membershipRepository: ctx.membershipRepository,
        invitationRepository: ctx.invitationRepository,
        clock: ctx.clock,
      },
      { organizationId: ORG, requesterUserId: OWNER, pendingOnly: true },
    );
    expect(list.items).toHaveLength(0);
  });
});

describe('memberships — تغییر نقش و حذف عضو', () => {
  let ctx: Ctx;

  beforeEach(async () => {
    ctx = buildContext();
    ctx.membershipRepository.create(
      createMembership({
        id: 'mem-manager',
        organizationId: ORG,
        userId: 'user-manager',
        role: MembershipRole.Manager,
        status: MembershipStatus.Active,
        createdAt: ctx.clock.now(),
      }),
    );
  });

  it('تغییر نقش عضو عادی انجام می‌شود', async () => {
    const result = await changeMemberRole(
      { membershipRepository: ctx.membershipRepository, clock: ctx.clock },
      {
        organizationId: ORG,
        requesterUserId: OWNER,
        targetUserId: 'user-manager',
        role: MembershipRole.Accountant,
      },
    );
    expect(result.role).toBe(MembershipRole.Accountant);
  });

  it('تغییر نقش owner خطا می‌دهد', async () => {
    await expect(
      changeMemberRole(
        { membershipRepository: ctx.membershipRepository, clock: ctx.clock },
        {
          organizationId: ORG,
          requesterUserId: OWNER,
          targetUserId: OWNER,
          role: MembershipRole.Viewer,
        },
      ),
    ).rejects.toThrow(CannotRemoveOwnerError);
  });

  it('حذف owner خطا می‌دهد', async () => {
    await expect(
      removeMember(
        { membershipRepository: ctx.membershipRepository, clock: ctx.clock },
        {
          organizationId: ORG,
          requesterUserId: OWNER,
          targetUserId: OWNER,
        },
      ),
    ).rejects.toThrow(CannotRemoveOwnerError);
  });

  it('حذف عضو عادی وضعیت را removed می‌کند', async () => {
    const result = await removeMember(
      { membershipRepository: ctx.membershipRepository, clock: ctx.clock },
      {
        organizationId: ORG,
        requesterUserId: OWNER,
        targetUserId: 'user-manager',
      },
    );
    expect(result.status).toBe(MembershipStatus.Removed);
  });
});

describe('memberships — RBAC', () => {
  let ctx: Ctx;

  beforeEach(async () => {
    ctx = buildContext();
    ctx.membershipRepository.create(
      createMembership({
        id: 'mem-viewer',
        organizationId: ORG,
        userId: 'user-viewer',
        role: MembershipRole.Viewer,
        status: MembershipStatus.Active,
        createdAt: ctx.clock.now(),
      }),
    );
  });

  it('viewer اجازه member:invite ندارد (InsufficientRoleError)', async () => {
    await expect(
      inviteMember(
        {
          membershipRepository: ctx.membershipRepository,
          invitationRepository: ctx.invitationRepository,
          userDirectory: ctx.userDirectory,
          smsSender: ctx.smsSender,
          clock: ctx.clock,
          idGenerator: ctx.idGenerator,
        },
        {
          organizationId: ORG,
          requesterUserId: 'user-viewer',
          phone: NEW_PHONE,
          role: MembershipRole.Viewer,
        },
      ),
    ).rejects.toThrow(InsufficientRoleError);
  });

  it('viewer اجازه member:remove ندارد', async () => {
    await expect(
      removeMember(
        { membershipRepository: ctx.membershipRepository, clock: ctx.clock },
        {
          organizationId: ORG,
          requesterUserId: 'user-viewer',
          targetUserId: 'user-viewer',
        },
      ),
    ).rejects.toThrow(InsufficientRoleError);
  });

  it('نگاشت نقش→مجوز: owner همه مجوزها، viewer فقط خواندنی‌ها', () => {
    expect(hasPermission(MembershipRole.Owner, Permission.MemberInvite)).toBe(true);
    expect(hasPermission(MembershipRole.Admin, Permission.MemberRemove)).toBe(true);
    expect(hasPermission(MembershipRole.Viewer, Permission.MemberInvite)).toBe(false);
    expect(hasPermission(MembershipRole.Viewer, Permission.ReportRead)).toBe(true);
    expect(hasPermission(MembershipRole.Accountant, Permission.LedgerWrite)).toBe(true);
    expect(hasPermission(MembershipRole.Warehouse, Permission.LedgerWrite)).toBe(false);
  });
});

describe('memberships — سقف پلن در دعوت عضو (maxUsers)', () => {
  it('وقتی به سقف کاربران پلن رسیده‌ایم، دعوت رد می‌شود و دعوت یتیمی ثبت نمی‌شود', async () => {
    const ctx = buildContext();
    const { InMemoryPlanRepository, InMemorySubscriptionRepository } = await import(
      '../billing/infrastructure/in-memory.repositories.js'
    );
    const { LimitExceededError } = await import('../billing/domain/errors.js');
    const planRepository = new InMemoryPlanRepository();
    const subscriptionRepository = new InMemorySubscriptionRepository();
    const now = new Date('2026-01-01T00:00:00Z');
    await planRepository.create({
      id: 'plan-limit-1',
      code: 'starter',
      name: 'Starter',
      priceRial: 100000,
      billingCycle: 'monthly',
      trialDays: 14,
      isActive: true,
      features: ['maxUsers'],
      limits: { maxUsers: 1 },
      createdAt: now,
      updatedAt: now,
    });
    await subscriptionRepository.create({
      id: 'sub-limit-1',
      organizationId: ORG,
      planId: 'plan-limit-1',
      status: 'active',
      startedAt: now,
      currentPeriodStart: now,
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      trialEndsAt: null,
      graceEndsAt: null,
      canceledAt: null,
      suspendedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      inviteMember(
        {
          membershipRepository: ctx.membershipRepository,
          invitationRepository: ctx.invitationRepository,
          userDirectory: ctx.userDirectory,
          smsSender: ctx.smsSender,
          clock: ctx.clock,
          idGenerator: ctx.idGenerator,
          planRepository,
          subscriptionRepository,
        },
        { organizationId: ORG, requesterUserId: OWNER, phone: NEW_PHONE, role: MembershipRole.Viewer },
      ),
    ).rejects.toBeInstanceOf(LimitExceededError);

    // هیچ دعوتی نباید ثبت شده باشد (قبلاً enforce بعد از create بود و ردیف یتیم می‌ماند).
    const invitations = await ctx.invitationRepository.listByOrganization(ORG);
    expect(invitations.length).toBe(0);
  });
});
