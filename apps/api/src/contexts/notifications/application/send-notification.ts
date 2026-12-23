/**
 * Notifications context — use case «ارسال اعلان».
 *
 * گام‌ها:
 * 1. ساخت entity با createNotification (اعتبارسنجی نوع/عنوان/بدنه).
 * 2. ذخیره در repository (منبع حقیقت برای حافظهٔ کاربر).
 * 3. ارسال به provider (push/email/SMS) در صورت وجود گیرندهٔ قابل ارسال.
 *
 * نکته: اگر provider خطا بدهد، اعلان در repository باقی می‌ماند و خطا به
 * فراخوان برگردانده می‌شود تا outbox/Retry در لایه بالاتر تصمیم بگیرد.
 */

import { createNotification } from '../domain/notification.js';
import type { NotificationType } from '../domain/notification.js';
import { renderTemplate, getTemplate, DEFAULT_NOTIFICATION_TEMPLATES } from '../domain/notification-template.js';
import type { TemplateRegistry } from './ports.js';
import type {
  Clock,
  IdGenerator,
  NotificationChannel,
  NotificationProvider,
  NotificationRepository,
} from './ports.js';

/** وابستگی‌های use case ارسال اعلان. */
export interface SendNotificationDeps {
  notificationRepository: NotificationRepository;
  provider: NotificationProvider;
  idGenerator: IdGenerator;
  clock: Clock;
  /** قالب‌های سفارشی؛ در صورت نبود، قالب پیش‌فرض type استفاده می‌شود. */
  templates?: TemplateRegistry;
}

/** ورودی use case. */
export interface SendNotificationInput {
  organizationId: string;
  /** گیرندهٔ خصوصی؛ null برای broadcast سازمانی. */
  userId: string | null;
  type: NotificationType;
  /** دادهٔ placeholderها و metadata. */
  data?: Record<string, unknown>;
  /** متن صریح؛ در صورت نبود از قالب type ساخته می‌شود. */
  title?: string;
  body?: string;
  /** کانال ارسال؛ پیش‌فرض push. */
  channel?: NotificationChannel;
  /** ارسال به provider انجام نشود (مثلاً broadcast بی‌گیرنده). */
  skipDelivery?: boolean;
}

/** خروجی use case. */
export interface SendNotificationOutput {
  notification: {
    id: string;
    organizationId: string;
    userId: string | null;
    type: NotificationType;
    title: string;
    body: string;
    data: Record<string, unknown>;
    readAt: Date | null;
    createdAt: Date;
  };
  delivered: boolean;
}

/** اجرای use case ارسال اعلان. */
export async function sendNotification(
  deps: SendNotificationDeps,
  input: SendNotificationInput,
): Promise<SendNotificationOutput> {
  const data = input.data ?? {};
  // عنوان/بدنهٔ صریح بر قالب اولویت دارد؛ اگر فقط یکی داده شود، دیگری از قالب می‌آید.
  const fromTemplate = renderTemplate(
    getTemplate(input.type, deps.templates ?? DEFAULT_NOTIFICATION_TEMPLATES),
    data,
  );
  const rendered = {
    title: input.title ?? fromTemplate.title,
    body: input.body ?? fromTemplate.body,
  };

  const notification = createNotification({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    userId: input.userId,
    type: input.type,
    title: rendered.title,
    body: rendered.body,
    data,
    createdAt: deps.clock.now(),
  });

  const saved = await deps.notificationRepository.create(notification);

  const channel: NotificationChannel = input.channel ?? 'push';
  const shouldDeliver =
    input.skipDelivery !== true && deps.provider.channels.includes(channel);

  if (shouldDeliver) {
    await deps.provider.send({
      notificationId: saved.id,
      organizationId: saved.organizationId,
      userId: saved.userId,
      channel,
      title: saved.title,
      body: saved.body,
      data: saved.data,
    });
  }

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
    delivered: shouldDeliver,
  };
}