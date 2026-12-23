/**
 * Memberships context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛ پیاده‌سازی
 * این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها با نسخه in-memory
 * جایگزین می‌شود.
 */

import type { Membership } from '../domain/membership.js';
import type { Invitation } from '../domain/invitation.js';

/** پورت دسترسی به عضویت‌ها. */
export interface MembershipRepository {
  create(membership: Membership): Promise<Membership>;
  findById(id: string): Promise<Membership | null>;
  findByOrganizationAndUser(
    organizationId: string,
    userId: string,
  ): Promise<Membership | null>;
  /** فهرست اعضای سازمان؛ به‌طور پیش‌فرض اعضای حذف‌شده کنار گذاشته می‌شوند. */
  listByOrganization(
    organizationId: string,
    options?: { includeRemoved?: boolean },
  ): Promise<Membership[]>;
  /**
   * فهرست عضویت‌های یک کاربر در همه سازمان‌ها (برای انتخاب سازمان پس از ورود).
   * اختیاری است تا stubهای تست قدیمی نشکنند.
   */
  listByUser?(userId: string): Promise<Membership[]>;
  update(membership: Membership): Promise<Membership>;
}

/** پورت دسترسی به دعوت‌ها. */
export interface InvitationRepository {
  create(invitation: Invitation): Promise<Invitation>;
  findById(id: string): Promise<Invitation | null>;
  /**
   * یافتن دعوت با هش توکن (بدون سازمان؛ چون در جریان accept کاربر هنوز
   * سازمان را نمی‌شناسد). فقط دعوت‌های در انتظار بررسی می‌شوند.
   */
  findByTokenHash(tokenHash: string): Promise<Invitation | null>;
  listByOrganization(
    organizationId: string,
    options?: { pendingOnly?: boolean },
  ): Promise<Invitation[]>;
  update(invitation: Invitation): Promise<Invitation>;
}

/**
 * پورت resolve کردن شماره موبایل به شناسه کاربر.
 * (در infrastructure روی جدول users پیاده می‌شود.)
 */
export interface UserDirectory {
  findByPhone(phone: string): Promise<{ readonly id: string } | null>;
}

/** پورت ارسال پیامک دعوت (توکن خام هرگز در DB ذخیره نمی‌شود). */
export interface InvitationSmsSender {
  sendInvitation(phone: string, token: string, organizationId: string): Promise<void>;
}

/** پورت تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}

/** پیاده‌سازی پیش‌فرض زمان واقعی. */
export const systemClock: Clock = { now: () => new Date() };

/** پیاده‌سازی پیش‌فرض تولید شناسه با crypto.randomUUID. */
export const uuidGenerator: IdGenerator = {
  generate: () => crypto.randomUUID(),
};
