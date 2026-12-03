/**
 * Notifications context — use case «شمارش اعلان‌های خوانده‌نشده».
 */

import type { NotificationRepository } from './ports.js';

/** وابستگی‌های use case شمارش. */
export interface GetUnreadCountDeps {
  notificationRepository: NotificationRepository;
}

/** ورودی use case. */
export interface GetUnreadCountInput {
  organizationId: string;
  /** فیلتر گیرنده؛ null یعنی فقط broadcast سازمانی. */
  userId?: string | null;
}

/** خروجی use case. */
export interface GetUnreadCountOutput {
  unreadCount: number;
}

/** اجرای use case شمارش خوانده‌نشده‌ها. */
export async function getUnreadCount(
  deps: GetUnreadCountDeps,
  input: GetUnreadCountInput,
): Promise<GetUnreadCountOutput> {
  const unreadCount = await deps.notificationRepository.countUnread(
    input.organizationId,
    input.userId ?? null,
  );
  return { unreadCount };
}