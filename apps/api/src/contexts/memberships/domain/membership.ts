/**
 * Memberships context — entity عضویت (membership).
 *
 * یک membership رابطه‌ی «کاربر ↔ سازمان» را مدل می‌کند و نقش و وضعیت آن را
 * نگه می‌دارد. توابع این فایل side-effect ندارند؛ تصمیم درباره‌ی ذخیره‌سازی با
 * repository است (همان الگوی context identity).
 */

/** نقش کاربر در سازمان. */
export const MembershipRole = {
  Owner: 'owner',
  Admin: 'admin',
  Manager: 'manager',
  Accountant: 'accountant',
  Warehouse: 'warehouse',
  Viewer: 'viewer',
} as const;

export type MembershipRole = (typeof MembershipRole)[keyof typeof MembershipRole];

/** همه‌ی نقش‌های معتبر (به‌ترتیب اهمیت). */
export const MEMBERSHIP_ROLES: readonly MembershipRole[] = [
  MembershipRole.Owner,
  MembershipRole.Admin,
  MembershipRole.Manager,
  MembershipRole.Accountant,
  MembershipRole.Warehouse,
  MembershipRole.Viewer,
];

/** وضعیت عضویت. */
export const MembershipStatus = {
  Invited: 'invited',
  Active: 'active',
  Suspended: 'suspended',
  Removed: 'removed',
} as const;

export type MembershipStatus = (typeof MembershipStatus)[keyof typeof MembershipStatus];

/** entity عضویت. */
export interface Membership {
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string;
  readonly role: MembershipRole;
  readonly status: MembershipStatus;
  /** شناسه‌ی کاربری که این عضو را دعوت کرده (null برای owner اولیه). */
  readonly invitedBy: string | null;
  readonly invitedAt: Date | null;
  readonly acceptedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** داده لازم برای ساخت عضویت جدید. */
export interface CreateMembershipInput {
  id: string;
  organizationId: string;
  userId: string;
  role: MembershipRole;
  /** وضعیت اولیه؛ پیش‌فرض active (افزودن مستقیم، نه از طریق دعوت). */
  status?: MembershipStatus;
  invitedBy?: string | null;
  invitedAt?: Date | null;
  acceptedAt?: Date | null;
  createdAt?: Date;
}

/** ساخت عضویت جدید. */
export function createMembership(input: CreateMembershipInput): Membership {
  const now = input.createdAt ?? new Date();
  const status = input.status ?? MembershipStatus.Active;
  return {
    id: input.id,
    organizationId: input.organizationId,
    userId: input.userId,
    role: input.role,
    status,
    invitedBy: input.invitedBy ?? null,
    invitedAt: input.invitedAt ?? null,
    acceptedAt: input.acceptedAt ?? (status === MembershipStatus.Active ? now : null),
    createdAt: now,
    updatedAt: now,
  };
}

/** آیا عضویت فعال است؟ (فقط active حق انجام کار در سازمان دارد) */
export function isMembershipActive(
  membership: Pick<Membership, 'status'>,
): boolean {
  return membership.status === MembershipStatus.Active;
}

/** تغییر نقش عضو؛ عضو owner قابل تغییر نیست (انتقال مالکیت در فاز بعدی). */
export function changeRole(
  membership: Membership,
  role: MembershipRole,
  now: Date = new Date(),
): Membership {
  if (membership.role === MembershipRole.Owner) {
    throw new Error('cannot change role of the organization owner');
  }
  return { ...membership, role, updatedAt: now };
}

/** تعلیق عضو (فقط عضو فعال). */
export function suspendMembership(
  membership: Membership,
  now: Date = new Date(),
): Membership {
  if (membership.status !== MembershipStatus.Active) {
    throw new Error('only an active membership can be suspended');
  }
  return { ...membership, status: MembershipStatus.Suspended, updatedAt: now };
}

/** فعال‌سازی مجدد عضو معلق. */
export function reactivateMembership(
  membership: Membership,
  now: Date = new Date(),
): Membership {
  if (membership.status !== MembershipStatus.Suspended) {
    throw new Error('only a suspended membership can be reactivated');
  }
  return { ...membership, status: MembershipStatus.Active, updatedAt: now };
}

/** حذف (نرم) عضو؛ owner قابل حذف نیست. */
export function removeMembership(
  membership: Membership,
  now: Date = new Date(),
): Membership {
  if (membership.role === MembershipRole.Owner) {
    throw new Error('the organization owner cannot be removed');
  }
  if (membership.status === MembershipStatus.Removed) {
    return membership;
  }
  return { ...membership, status: MembershipStatus.Removed, updatedAt: now };
}
