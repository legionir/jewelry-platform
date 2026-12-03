/**
 * Notifications context — use case «علامت‌زدن یک اعلان به‌عنوان خوانده».
 */

import { markRead } from '../domain/notification.js';
import { NotificationNotFoundError } from '../domain/errors.js';
import type { Clock, NotificationRepository } from './ports.js';

/** وابستگی‌های use case. */
export interface MarkReadDeps {
  notificationRepository: NotificationRepository;
  clock: Clock;
}

/** ورودی use case. */
export interface MarkReadInput {
  organizationId: string;
  id: string;
}

/** خروجی use case. */
export interface MarkReadOutput {
  notification: {
    id: string;
    organizationId: string;
    userId: string | null;
    type: string;
    title: string;
    body: string;
    data: Record<string, unknown>;
    readAt: Date | null;
    createdAt: Date;
  };
}

/** اجرای use case: اعلان را خوانده علامت می‌زند. */
export async function markNotificationRead(
  deps: MarkReadDeps,
  input: MarkReadInput,
): Promise<MarkReadOutput> {
  const existing = await deps.notificationRepository.findById(
    input.organizationId,
    input.id,
  );
  if (existing === null) {
    throw new NotificationNotFoundError(input.id);
  }

  const updated = markRead(existing, deps.clock.now());
  const saved = await deps.notificationRepository.save(updated);
  return {
    notification: {
      id: saved.id,
      organizationId: saved.organizationId,
      userId: saved.userId,
      type: saved.type,
      title: saved.title,
      body: saved.body,
      data: saved.data,
      readAt: saved.readAt,
      createdAt: saved.createdAt,
    },
  };
}