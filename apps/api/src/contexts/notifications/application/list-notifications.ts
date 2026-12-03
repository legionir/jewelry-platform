/**
 * Notifications context — use case «فهرست اعلان‌ها» (فیلتر unread + pagination).
 */

import type {
  NotificationListFilter,
  NotificationPage,
  NotificationRepository,
} from './ports.js';

/** وابستگی‌های use case فهرست اعلان‌ها. */
export interface ListNotificationsDeps {
  notificationRepository: NotificationRepository;
}

/** ورودی use case. */
export interface ListNotificationsInput {
  organizationId: string;
  unreadOnly?: boolean;
  /** فیلتر گیرنده؛ null یعنی فقط broadcast سازمانی. */
  userId?: string | null;
  limit?: number;
  offset?: number;
}

/** خروجی use case. */
export interface ListNotificationsOutput {
  items: NotificationPage['items'];
  total: number;
  limit: number;
  offset: number;
}

/** اجرای use case فهرست اعلان‌ها. */
export async function listNotifications(
  deps: ListNotificationsDeps,
  input: ListNotificationsInput,
): Promise<ListNotificationsOutput> {
  const limit = normalizeLimit(input.limit);
  const offset = normalizeOffset(input.offset);
  const filter: NotificationListFilter = {
    ...(input.unreadOnly !== undefined ? { unreadOnly: input.unreadOnly } : {}),
    ...(input.userId !== undefined ? { userId: input.userId } : {}),
    limit,
    offset,
  };

  const page = await deps.notificationRepository.list(
    input.organizationId,
    filter,
  );
  return {
    items: page.items,
    total: page.total,
    limit: page.limit,
    offset: page.offset,
  };
}

/** نرمال‌سازی limit به بازهٔ 1..100. */
function normalizeLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isInteger(limit) || limit < 1) {
    return 50;
  }
  return Math.min(limit, 100);
}

/** نرمال‌سازی offset به عدد صحیح نامنفی. */
function normalizeOffset(offset: number | undefined): number {
  if (offset === undefined || !Number.isInteger(offset) || offset < 0) {
    return 0;
  }
  return offset;
}