/**
 * Notifications context — barrel لایه application.
 */

export { sendNotification } from './send-notification.js';
export type {
  SendNotificationDeps,
  SendNotificationInput,
  SendNotificationOutput,
} from './send-notification.js';

export { listNotifications } from './list-notifications.js';
export type {
  ListNotificationsDeps,
  ListNotificationsInput,
  ListNotificationsOutput,
} from './list-notifications.js';

export { markNotificationRead } from './mark-read.js';
export type {
  MarkReadDeps,
  MarkReadInput,
  MarkReadOutput,
} from './mark-read.js';

export { markAllNotificationsRead } from './mark-all-read.js';
export type {
  MarkAllReadDeps,
  MarkAllReadInput,
  MarkAllReadOutput,
} from './mark-all-read.js';

export { getUnreadCount } from './get-unread-count.js';
export type {
  GetUnreadCountDeps,
  GetUnreadCountInput,
  GetUnreadCountOutput,
} from './get-unread-count.js';

export type {
  NotificationChannel,
  NotificationListFilter,
  NotificationPage,
  NotificationProvider,
  NotificationRepository,
  OutgoingNotification,
  TemplateRegistry,
  Clock,
  IdGenerator,
} from './ports.js';
export { systemClock, uuidGenerator } from './ports.js';