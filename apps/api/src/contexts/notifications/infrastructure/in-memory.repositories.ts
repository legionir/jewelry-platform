/**
 * Notifications context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند.
 */

import type { Notification } from '../domain/notification.js';
import type {
  NotificationListFilter,
  NotificationPage,
  NotificationRepository,
} from '../application/ports.js';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

/** repository اعلان‌ها در حافظه. */
export class InMemoryNotificationRepository implements NotificationRepository {
  private readonly notifications = new Map<string, Notification>();

  async create(notification: Notification): Promise<Notification> {
    this.notifications.set(notification.id, notification);
    return notification;
  }

  async findById(
    organizationId: string,
    id: string,
  ): Promise<Notification | null> {
    const notification = this.notifications.get(id);
    if (
      notification === undefined ||
      notification.organizationId !== organizationId
    ) {
      return null;
    }
    return notification;
  }

  async save(notification: Notification): Promise<Notification> {
    this.notifications.set(notification.id, notification);
    return notification;
  }

  async saveMany(
    notifications: readonly Notification[],
  ): Promise<Notification[]> {
    for (const notification of notifications) {
      this.notifications.set(notification.id, notification);
    }
    return [...notifications];
  }

  async list(
    organizationId: string,
    filter: NotificationListFilter = {},
  ): Promise<NotificationPage> {
    const limit = normalizeLimit(filter.limit);
    const offset = normalizeOffset(filter.offset);
    const matched = this.match(organizationId, filter);
    return {
      items: matched.slice(offset, offset + limit),
      total: matched.length,
      limit,
      offset,
    };
  }

  async countUnread(
    organizationId: string,
    userId?: string | null,
  ): Promise<number> {
    const matched = this.match(organizationId, {
      unreadOnly: true,
      ...(userId !== undefined && userId !== null ? { userId } : {}),
    });
    return matched.length;
  }

  /** فقط تست: دسترسی مستقیم. */
  get(id: string): Notification | undefined {
    return this.notifications.get(id);
  }

  /** اعمال فیلتر و مرتب‌سازی نزولی بر اساس createdAt. */
  private match(
    organizationId: string,
    filter: NotificationListFilter,
  ): Notification[] {
    const unreadOnly = filter.unreadOnly === true;
    const hasUserFilter = filter.userId !== undefined;
    const userId = filter.userId ?? null;

    return [...this.notifications.values()]
      .filter((notification) => {
        if (notification.organizationId !== organizationId) {
          return false;
        }
        if (unreadOnly && notification.readAt !== null) {
          return false;
        }
        if (hasUserFilter && notification.userId !== userId) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
}

/** نرمال‌سازی limit به بازهٔ 1..100. */
function normalizeLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isInteger(limit) || limit < 1) {
    return DEFAULT_LIMIT;
  }
  return Math.min(limit, MAX_LIMIT);
}

/** نرمال‌سازی offset به عدد صحیح نامنفی. */
function normalizeOffset(offset: number | undefined): number {
  if (offset === undefined || !Number.isInteger(offset) || offset < 0) {
    return 0;
  }
  return offset;
}