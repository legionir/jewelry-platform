/**
 * Memberships context — use case «دعوت عضو جدید».
 *
 * جریان:
 * 1. بررسی مجوز فرستنده (`member:invite`) از طریق RBAC.
 * 2. بررسی تکراری نبودن عضو (شماره‌ای که از قبل عضو فعال است).
 * 3. تولید توکن امن، ذخیره «هش» آن در DB و ارسال توکن خام با پیامک.
 * 4. توکن خام فقط در پاسخ همین یک‌بار برمی‌گردد (لینک دعوت).
 */

import { MembershipRole } from '../domain/membership.js';
import {
  generateInvitationToken,
  createInvitation,
} from '../domain/invitation.js';
import {
  AlreadyMemberError,
  MembershipNotFoundError,
} from '../domain/errors.js';
import { Permission, assertPermission } from '../domain/rbac.js';
import type {
  Clock,
  IdGenerator,
  InvitationRepository,
  InvitationSmsSender,
  MembershipRepository,
  UserDirectory,
} from './ports.js';
import { enforceLimit } from '../../billing/index.js';
import type { PlanRepository, SubscriptionRepository } from '../../billing/index.js';

/** وابستگی‌های use case دعوت عضو. */
export interface InviteMemberDeps {
  membershipRepository: MembershipRepository;
  invitationRepository: InvitationRepository;
  userDirectory: UserDirectory;
  smsSender: InvitationSmsSender;
  clock: Clock;
  idGenerator: IdGenerator;
  /** وابستگی‌های enforce حق دسترسی (اختیاری؛ اگر wiring نشده باشد enforce انجام نمی‌شود). */
  planRepository?: PlanRepository;
  subscriptionRepository?: SubscriptionRepository;
}

/** ورودی use case. */
export interface InviteMemberInput {
  organizationId: string;
  /** کاربری که دعوت را می‌فرستد (برای بررسی مجوز). */
  requesterUserId: string;
  phone: string;
  role: MembershipRole;
  /** مدت اعتبار دعوت؛ پیش‌فرض ۷ روز. */
  ttlMs?: number;
}

/** خروجی use case (شامل توکن خام که فقط یک‌بار داده می‌شود). */
export interface InviteMemberOutput {
  invitationId: string;
  organizationId: string;
  phone: string;
  role: MembershipRole;
  expiresAt: Date;
  /** توکن خام دعوت؛ فقط همین یک‌بار. */
  token: string;
}

/** اجرای use case دعوت عضو. */
export async function inviteMember(
  deps: InviteMemberDeps,
  input: InviteMemberInput,
): Promise<InviteMemberOutput> {
  const now = deps.clock.now();

  const requester = await deps.membershipRepository.findByOrganizationAndUser(
    input.organizationId,
    input.requesterUserId,
  );
  if (requester === null || requester.status !== 'active') {
    throw new MembershipNotFoundError(input.organizationId, input.requesterUserId);
  }
  assertPermission(requester.role, Permission.MemberInvite);

  // بررسی عضو تکراری: اگر شماره به کاربر موجود با عضویت فعال نگاشت شود.
  const existingUser = await deps.userDirectory.findByPhone(input.phone);
  if (existingUser !== null) {
    const existing = await deps.membershipRepository.findByOrganizationAndUser(
      input.organizationId,
      existingUser.id,
    );
    if (existing !== null && existing.status === 'active') {
      throw new AlreadyMemberError(input.phone);
    }
  }

  const token = generateInvitationToken();
  const invitation = createInvitation({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    phone: input.phone,
    role: input.role,
    token,
    createdBy: input.requesterUserId,
    ...(input.ttlMs !== undefined ? { ttlMs: input.ttlMs } : {}),
    createdAt: now,
  });

  // enforce حق دسترسی: اگر پلن maxUsers را محدود کرده، دعوت عضو جدید نباید
  // حد مجاز را عبور کند. این بررسی پیش از ثبت دعوت انجام می‌شود تا در صورت
  // رد شدن، دعوت یتیمی در پایگاه‌داده باقی نماند.
  if (deps.planRepository && deps.subscriptionRepository) {
    const currentMembers = await deps.membershipRepository.listByOrganization(
      input.organizationId,
    );
    await enforceLimit(
      {
        planRepository: deps.planRepository,
        subscriptionRepository: deps.subscriptionRepository,
      },
      input.organizationId,
      'maxUsers',
      currentMembers.length,
    );
  }

  await deps.invitationRepository.create(invitation);

  // ارسال توکن خام فقط از طریق provider پیامک.
  await deps.smsSender.sendInvitation(input.phone, token, input.organizationId);

  return {
    invitationId: invitation.id,
    organizationId: invitation.organizationId,
    phone: invitation.phone,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
    token,
  };
}
