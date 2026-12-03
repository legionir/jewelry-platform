/**
 * Notifications context — use case «علامت‌زدن همهٔ اعلان‌ها به‌عنوان خوانده».
 *
 * ابتدا همهٔ خوانده‌نشده‌ها (در محدودهٔ فیلتر) خوانده می‌شوند، سپس نتیجه در یک
 * فراخوانی repository ذخیره می‌شود.
 */

import { markAllRead } from '../domain/notification.js';
import type { Clock, NotificationRepository } from './ports.js';

/** وابستگی‌های use case. */
export interface MarkAllReadDeps {
  notificationRepository: NotificationRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface MarkAllReadInput {
  organizationId: string;
  /** فیلتر گیرنده؛ null یعنی فقط broadcast سازمانی. */
  userId?: string | null;
}

/** خروجی use case. */
export interface MarkAllReadOutput {
  updatedCount: number;
  readAt: Date;
}

/** اجرای use case: همهٔ خوانده‌نشده‌ها را خوانده می‌کند. */
export async function markAllNotificationsRead(
  deps: MarkAllReadDeps,
  input: MarkAllReadInput,
): Promise<MarkAllReadOutput> {
  const readAt = deps.clock.now();
  const page = await deps.notificationRepository.list(input.organizationId, {
    unreadOnly: true,
    ...(input.userId !== undefined ? { userId: input.userId } : {}),
    limit: 100,
    offset: 0,
  });

  let updatedCount = 0;
  let offset = 0;
  // همهٔ صفحات خوانده‌نشده‌ها پیمایش می‌شوند تا شمارش کامل باشد.
  for (;;) {
    const batch =
      offset === 0
        ? page
        : await deps.notificationRepository.list(input.organizationId, {
            unreadOnly: true,
            ...(input.userId !== undefined ? { userId: input.userId } : {}),
            limit: 100,
            offset,
          });
    if (batch.items.length === 0) {
      break;
    }
    const updated = markAllRead(batch.items, readAt);
    await deps.notificationRepository.saveMany(updated);
    updatedCount += updated.length;
    if (batch.items.length < 100) {
      break;
    }
    offset += batch.items.length;
  }

  return { updatedCount, readAt };
}