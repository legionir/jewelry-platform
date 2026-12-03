/**
 * Notifications context — public API (barrel).
 *
 * سایر contextها فقط می‌توانند از این فایل import کنند، نه از
 * notifications/domain، notifications/application، notifications/infrastructure
 * یا notifications/presentation.
 */

export const NOTIFICATIONS_CONTEXT = 'notifications';

export type {
  Notification,
  NotificationType,
  CreateNotificationInput,
} from './domain/notification.js';
export {
  NOTIFICATION_TYPES,
  NOTIFICATION_TITLE_MAX_LENGTH,
  NOTIFICATION_BODY_MAX_LENGTH,
  isKnownNotificationType,
  createNotification,
  isUnread,
  markRead,
  markAllRead,
} from './domain/notification.js';
export type {
  NotificationTemplate,
  RenderTemplateOptions,
} from './domain/notification-template.js';
export {
  DEFAULT_NOTIFICATION_TEMPLATES,
  PLACEHOLDER_PATTERN,
  extractPlaceholders,
  renderTemplateText,
  renderTemplate,
  getTemplate,
  InvalidTemplatePlaceholderError,
  MissingTemplatePlaceholderError,
} from './domain/notification-template.js';
export type {
  NotificationListFilter,
  NotificationPage,
  NotificationChannel,
  OutgoingNotification,
  NotificationProvider,
  NotificationRepository,
  Clock,
  IdGenerator,
  TemplateRegistry,
} from './application/ports.js';
export { systemClock, uuidGenerator } from './application/ports.js';
export type {
  SendNotificationDeps,
  SendNotificationInput,
  SendNotificationOutput,
} from './application/send-notification.js';
export { sendNotification } from './application/send-notification.js';
export type {
  ListNotificationsDeps,
  ListNotificationsInput,
  ListNotificationsOutput,
} from './application/list-notifications.js';
export { listNotifications } from './application/list-notifications.js';
export type {
  MarkReadDeps,
  MarkReadInput,
  MarkReadOutput,
} from './application/mark-read.js';
export { markNotificationRead } from './application/mark-read.js';
export type {
  MarkAllReadDeps,
  MarkAllReadInput,
  MarkAllReadOutput,
} from './application/mark-all-read.js';
export { markAllNotificationsRead } from './application/mark-all-read.js';
export type {
  GetUnreadCountDeps,
  GetUnreadCountInput,
  GetUnreadCountOutput,
} from './application/get-unread-count.js';
export { getUnreadCount } from './application/get-unread-count.js';
export {
  InMemoryNotificationRepository,
  FakeNotificationProvider,
  normalizeSearchText,
} from './infrastructure/index.js';
export type {
  FakeNotificationProviderOptions,
  SearchDocument,
  SearchDocumentId,
  SearchHit,
  SearchQuery,
  SearchIndex,
} from './infrastructure/index.js';
export {
  registerNotificationRoutes,
  type NotificationRoutesDeps,
} from './presentation/index.js';
export {
  NotificationError,
  NotificationNotFoundError,
  InvalidNotificationTypeError,
  TemplateNotFoundError,
} from './domain/errors.js';

export type { Notification as NotificationEntity } from './domain/notification.js';
