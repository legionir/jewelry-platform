/**
 * Notifications context — entity «اعلان» (Notification).
 *
 * یک اعلان برای یک گیرنده (کاربر) یا برای کل اعضای یک سازمان (broadcast)
 * ساخته می‌شود. اعلان‌ها در حافظهٔ کاربر نمایش داده می‌شوند و در صورت نیاز
 * از طریق NotificationProvider (push/email/SMS) به بیرون ارسال می‌شوند.
 *
 * قواعد غیرقابل مذاکره:
 * - `organizationId` همیشه ستون‌بندی (tenant) است و اعلان هرگز از سازمان
 *   دیگری قابل خواندن نیست.
 * - `userId` برای اعلان خصوصی الزامی است و برای اعلان سازمانی (broadcast)
 *   null می‌ماند.
 * - `data` فقط metadata است؛ هرگز توکن یا رمز در آن قرار نمی‌گیرد.
 */

import { InvalidNotificationTypeError } from './errors.js';

/** انواع اعلان‌های پشتیبانی‌شده در نسخه اول. */
export const NOTIFICATION_TYPES = [
  'order.received',
  'order.status_changed',
  'relationship.requested',
  'relationship.accepted',
  'consent.granted',
  'consent.revoked',
  'document.required',
  'payment.received',
  'organization.announcement',
  'billing.reminder',
] as const;

/** نوع اعلان (رشته پایدار و قابل انتقال بین لایه‌ها). */
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** حداکثر طول عنوان اعلان. */
export const NOTIFICATION_TITLE_MAX_LENGTH = 200;
/** حداکثر طول بدنهٔ اعلان. */
export const NOTIFICATION_BODY_MAX_LENGTH = 2000;

/** entity اعلان. */
export interface Notification {
  readonly id: string;
  /** سازمان صاحب اعلان (tenant). */
  readonly organizationId: string;
  /** گیرندهٔ خصوصی؛ برای اعلان سازمانی (broadcast) null است. */
  readonly userId: string | null;
  readonly type: NotificationType;
  readonly title: string;
  readonly body: string;
  /** متادیتا (jsonb) برای نمایش یا پیوند به منبع. */
  readonly data: Record<string, unknown>;
  /** زمان خواندن؛ null یعنی هنوز خوانده نشده است. */
  readonly readAt: Date | null;
  readonly createdAt: Date;
}

/** دادهٔ لازم برای ساخت اعلان جدید. */
export interface CreateNotificationInput {
  id: string;
  organizationId: string;
  userId: string | null;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  createdAt?: Date;
}

/** آیا نوع داده‌شده در فهرست انواع معتبر است؟ */
export function isKnownNotificationType(type: string): boolean {
  return (NOTIFICATION_TYPES as readonly string[]).includes(type);
}

/** ساخت اعلان با اعتبارسنجی نوع، عنوان و بدنه. */
export function createNotification(input: CreateNotificationInput): Notification {
  const organizationId = input.organizationId.trim();
  if (organizationId.length === 0) {
    throw new InvalidNotificationTypeError('organizationId');
  }
  if (input.userId !== null && input.userId.trim().length === 0) {
    throw new InvalidNotificationTypeError('userId');
  }
  if (!isKnownNotificationType(input.type)) {
    throw new InvalidNotificationTypeError(input.type);
  }
  const title = input.title.trim();
  if (title.length === 0 || title.length > NOTIFICATION_TITLE_MAX_LENGTH) {
    throw new InvalidNotificationTypeError('title');
  }
  const body = input.body.trim();
  if (body.length === 0 || body.length > NOTIFICATION_BODY_MAX_LENGTH) {
    throw new InvalidNotificationTypeError('body');
  }

  return {
    id: input.id,
    organizationId,
    userId: input.userId === null ? null : input.userId.trim(),
    type: input.type,
    title,
    body,
    data: input.data ?? {},
    readAt: null,
    createdAt: input.createdAt ?? new Date(),
  };
}

/** آیا این اعلان هنوز خوانده نشده است؟ */
export function isUnread(notification: Notification): boolean {
  return notification.readAt === null;
}

/** علامت‌زدن یک اعلان به‌عنوان خوانده (immutable). */
export function markRead(
  notification: Notification,
  readAt: Date = new Date(),
): Notification {
  if (!isUnread(notification)) {
    return notification;
  }
  return { ...notification, readAt };
}

/** علامت‌زدن همهٔ اعلان‌های داده‌شده به‌عنوان خوانده (immutable). */
export function markAllRead(
  notifications: readonly Notification[],
  readAt: Date = new Date(),
): Notification[] {
  return notifications.map((notification) => markRead(notification, readAt));
}