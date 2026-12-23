/**
 * Notifications context — routeهای Fastify (اعلان‌ها).
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت
 * خطا به پاسخ استاندارد {error:{code,message}} که error handler سراسری انجام
 * می‌دهد.
 *
 * tenant isolation: شناسهٔ سازمان همیشه از هدر `x-organization-id` گرفته
 * می‌شود (نه از body/query) تا یک سازمان نتواند اعلان دیگری را بخواند یا
 * علامت‌زد.
 *
 * مسیرهای ارسال اعلان (POST /notifications) عمداً در این فایل نیستند:
 * ارسال از لایهٔ دامنهٔ سایر contextها (سفارش/ارتباط/موافقت) انجام می‌شود و
 * اینجا فقط مسیرهای خواندن/مدیریت اعلان‌های کاربر قرار دارد.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { listNotifications } from '../application/list-notifications.js';
import { sendNotification } from '../application/send-notification.js';
import type { NotificationProvider } from '../application/ports.js';
import { markNotificationRead } from '../application/mark-read.js';
import { markAllNotificationsRead } from '../application/mark-all-read.js';
import { getUnreadCount } from '../application/get-unread-count.js';
import { UnauthorizedError } from '../../shared/domain/errors.js';
import type {
  Clock,
  IdGenerator,
  NotificationRepository,
  TemplateRegistry,
} from '../application/ports.js';

/** وابستگی‌های routeهای notifications. */
export interface NotificationRoutesDeps {
  notificationRepository: NotificationRepository;
  /** اختیاری: برای ارسال از مسیرهای دیگر (اینجا استفاده نمی‌شود). */
  provider?: import('../application/ports.js').NotificationProvider;
  clock: Clock;
  idGenerator: IdGenerator;
  /** قالب‌های سفارشی (اختیاری). */
  templates?: TemplateRegistry;
}

/** schema پارامتر شناسهٔ اعلان. */
const notificationIdParams = z.object({
  id: z.string().min(1),
});

/**
 * پارس بولین query: `z.coerce.boolean()` رشتهٔ «false» را هم true می‌کرد.
 * فقط true/false/1/0 پذیرفته می‌شود.
 */
const booleanQuery = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

/** schema فیلترهای فهرست اعلان‌ها. */
const listNotificationsQuerySchema = z
  .object({
    unreadOnly: booleanQuery.optional(),
    /** فقط اعلان‌های سازمانی (broadcast با userId=null). */
    broadcastOnly: booleanQuery.optional(),
    userId: z.string().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    offset: z.coerce.number().int().min(0).optional(),
  })
  .refine((q) => !(q.broadcastOnly === true && q.userId !== undefined), {
    message: 'broadcastOnly و userId با هم قابل استفاده نیستند.',
  });

/** schema ایجاد اعلان سازمانی از مسیر HTTP. */
const createNotificationSchema = z.object({
  type: z.literal('organization.announcement'),
  title: z.string().min(1).max(200).optional(),
  body: z.string().min(1).max(2000),
  data: z.record(z.string(), z.unknown()).optional(),
  /** null یعنی broadcast سازمانی؛ خالی یعنی اعلان شخصی به همان کاربر. */
  userId: z.string().min(1).nullable().optional(),
  channel: z.enum(['push', 'email', 'sms']).optional(),
});

/** schema فیلتر گیرندهٔ شمارش خوانده‌نشده‌ها. */
const unreadCountQuerySchema = z.object({
  userId: z.string().min(1).optional(),
});

/** schema فیلتر گیرندهٔ «خواندن همه». */
const readAllQuerySchema = z.object({
  userId: z.string().min(1).optional(),
});

/** provider خالی وقتی تزریق نشده است (ارسال بیرونی انجام نمی‌شود). */
const NO_PROVIDER: NotificationProvider = {
  channels: [],
  send: async () => undefined,
};

/** استخراج شناسهٔ سازمان جاری از هدر (tenant isolation). */
function currentOrganizationId(request: { headers: Record<string, unknown> }): string {
  const raw = request.headers['x-organization-id'];
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new UnauthorizedError('هدر x-organization-id الزامی است.');
  }
  return raw;
}

/** سریال‌سازی اعلان برای پاسخ HTTP (تاریخ‌ها ISO-8601). */
function serializeNotification(notification: {
  id: string;
  organizationId: string;
  userId: string | null;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  readAt: Date | null;
  createdAt: Date;
}): Record<string, unknown> {
  return {
    id: notification.id,
    organizationId: notification.organizationId,
    userId: notification.userId,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    data: notification.data,
    readAt: notification.readAt === null ? null : notification.readAt.toISOString(),
    createdAt: notification.createdAt.toISOString(),
  };
}

/** ثبت routeهای notifications روی instance. */
export function registerNotificationRoutes(
  app: FastifyInstance,
  deps: NotificationRoutesDeps,
): void {
  // GET /notifications — فهرست اعلان‌های سازمان جاری (فیلتر unread + pagination).
  app.get('/notifications', async (request, reply) => {
    const query = listNotificationsQuerySchema.parse(request.query);
    const effectiveUserId =
      query.broadcastOnly === true ? null : query.userId;
    const result = await listNotifications(
      { notificationRepository: deps.notificationRepository },
      {
        organizationId: currentOrganizationId(request),
        ...(query.unreadOnly !== undefined ? { unreadOnly: query.unreadOnly } : {}),
        ...(effectiveUserId !== undefined ? { userId: effectiveUserId } : {}),
        ...(query.limit !== undefined ? { limit: query.limit } : {}),
        ...(query.offset !== undefined ? { offset: query.offset } : {}),
      },
    );
    return reply.status(200).send({
      items: result.items.map(serializeNotification),
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    });
  });

  // GET /notifications/unread-count — تعداد اعلان‌های خوانده‌نشده.
  app.get('/notifications/unread-count', async (request, reply) => {
    const query = unreadCountQuerySchema.parse(request.query);
    const result = await getUnreadCount(
      { notificationRepository: deps.notificationRepository },
      {
        organizationId: currentOrganizationId(request),
        ...(query.userId !== undefined ? { userId: query.userId } : {}),
      },
    );
    return reply.status(200).send(result);
  });

  // POST /notifications/:id/read — علامت‌زدن یک اعلان به‌عنوان خوانده.
  app.post('/notifications/:id/read', async (request, reply) => {
    const params = notificationIdParams.parse(request.params);
    const result = await markNotificationRead(
      { notificationRepository: deps.notificationRepository, clock: deps.clock },
      { organizationId: currentOrganizationId(request), id: params.id },
    );
    return reply.status(200).send({ notification: serializeNotification(result.notification) });
  });


  // POST /notifications — ایجاد اعلان سازمانی (announcement) از مسیر HTTP.
  // گیرندهٔ null یعنی broadcast سازمانی. اعلان‌های رویدادی (سفارش/پرداخت/...)
  // همچنان از use caseهای دامنه ساخته می‌شوند و این مسیر فقط announcement است.
  app.post('/notifications', async (request, reply) => {
    const organizationId = currentOrganizationId(request);
    const body = createNotificationSchema.parse(request.body);
    const senderRaw = request.headers['x-user-id'];
    const senderUserId = typeof senderRaw === 'string' && senderRaw.length > 0 ? senderRaw : undefined;
    const data: Record<string, unknown> = {
      ...(body.data ?? {}),
      ...(senderUserId !== undefined ? { senderUserId } : {}),
    };
    const result = await sendNotification(
      {
        notificationRepository: deps.notificationRepository,
        provider: deps.provider ?? NO_PROVIDER,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
        ...(deps.templates !== undefined ? { templates: deps.templates } : {}),
      },
      {
        organizationId,
        userId: body.userId ?? null,
        type: body.type,
        data,
        ...(body.title !== undefined ? { title: body.title } : {}),
        body: body.body,
        ...(body.channel !== undefined ? { channel: body.channel } : {}),
        ...(deps.provider === undefined ? { skipDelivery: true } : {}),
      },
    );
    return reply.status(201).send({
      notification: serializeNotification(result.notification),
      delivered: result.delivered,
    });
  });

  // POST /notifications/read-all — علامت‌زدن همهٔ خوانده‌نشده‌ها.
  app.post('/notifications/read-all', async (request, reply) => {
    const query = readAllQuerySchema.parse(request.query);
    const result = await markAllNotificationsRead(
      { notificationRepository: deps.notificationRepository, clock: deps.clock },
      {
        organizationId: currentOrganizationId(request),
        ...(query.userId !== undefined ? { userId: query.userId } : {}),
      },
    );
    return reply.status(200).send(result);
  });
}
