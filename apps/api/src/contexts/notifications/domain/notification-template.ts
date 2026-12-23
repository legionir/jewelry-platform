/**
 * Notifications context — قالب اعلان (NotificationTemplate).
 *
 * قالب نگاشت `type` به یک عنوان و بدنه با placeholder است؛ placeholderها با
 * مقادیر `data` اعلان جایگزین می‌شوند (مثلاً `{{orderNumber}}`).
 *
 * قواعد:
 * - placeholder نامعتبر (خالی) خطا می‌دهد تا قالب شکسته هرگز منتشر نشود.
 * - placeholder ناشناخته در `data` بدون خطا خالی می‌شود تا متن ناقص تولید شود
 *   اما مسیر ارسال قطع نشود؛ توسعه‌دهنده می‌تواند با `strict` آن را خطا کند.
 */

import { TemplateNotFoundError } from './errors.js';
import type { NotificationType } from './notification.js';

/** الگوی placeholder داخل قالب. */
export const PLACEHOLDER_PATTERN = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g;

/** قالب یک نوع اعلان. */
export interface NotificationTemplate {
  readonly type: NotificationType;
  readonly titleTemplate: string;
  readonly bodyTemplate: string;
}

/** گزینه‌های رندر قالب. */
export interface RenderTemplateOptions {
  /** در حالت strict، placeholder بدون مقدار خطا می‌دهد. */
  readonly strict?: boolean;
}

/** خطای placeholder نامعتبر در قالب. */
export class InvalidTemplatePlaceholderError extends Error {
  constructor(placeholder: string) {
    super(`placeholder قالب نامعتبر است: ${placeholder}`);
    this.name = 'InvalidTemplatePlaceholderError';
  }
}

/** خطای مقدار گمشده برای placeholder در حالت strict. */
export class MissingTemplatePlaceholderError extends Error {
  constructor(placeholder: string) {
    super(`مقدار placeholder در data یافت نشد: ${placeholder}`);
    this.name = 'MissingTemplatePlaceholderError';
  }
}

/** قالب‌های پیش‌فرض نسخه اول. */
export const DEFAULT_NOTIFICATION_TEMPLATES: Readonly<
  Record<NotificationType, NotificationTemplate>
> = {
  'order.received': {
    type: 'order.received',
    titleTemplate: 'سفارش {{orderNumber}} دریافت شد',
    bodyTemplate: 'سفارش {{orderNumber}} به مبلغ {{amount}} ثبت شد.',
  },
  'order.status_changed': {
    type: 'order.status_changed',
    titleTemplate: 'وضعیت سفارش {{orderNumber}} تغییر کرد',
    bodyTemplate: 'وضعیت سفارش {{orderNumber}} به {{status}} تغییر یافت.',
  },
  'relationship.requested': {
    type: 'relationship.requested',
    titleTemplate: 'درخواست ارتباط از {{fromName}}',
    bodyTemplate: '{{fromName}} درخواست برقراری ارتباط داده است.',
  },
  'relationship.accepted': {
    type: 'relationship.accepted',
    titleTemplate: 'ارتباط با {{toName}} پذیرفته شد',
    bodyTemplate: 'ارتباط با {{toName}} برقرار شد.',
  },
  'consent.granted': {
    type: 'consent.granted',
    titleTemplate: 'اجازهٔ اشتراک‌گذاری داده صادر شد',
    bodyTemplate: 'اجازهٔ اشتراک‌گذاری داده برای {{purpose}} صادر شد.',
  },
  'consent.revoked': {
    type: 'consent.revoked',
    titleTemplate: 'اجازهٔ اشتراک‌گذاری داده لغو شد',
    bodyTemplate: 'اجازهٔ اشتراک‌گذاری داده برای {{purpose}} لغو شد.',
  },
  'document.required': {
    type: 'document.required',
    titleTemplate: 'سند مورد نیاز: {{documentType}}',
    bodyTemplate: 'برای ادامه، سند {{documentType}} مورد نیاز است.',
  },
  'payment.received': {
    type: 'payment.received',
    titleTemplate: 'پرداخت {{amount}} دریافت شد',
    bodyTemplate: 'پرداخت {{amount}} برای {{reference}} ثبت شد.',
  },
  'organization.announcement': {
    type: 'organization.announcement',
    titleTemplate: 'اطلاعیه سازمان',
    bodyTemplate: '{{message}}',
  },
  'billing.reminder': {
    type: 'billing.reminder',
    titleTemplate: 'یادآوری اشتراک — {{reminderKind}}',
    bodyTemplate: '{{message}}',
  },
};

/** استخراج نام placeholderهای یک متن قالب. */
export function extractPlaceholders(template: string): string[] {
  const names: string[] = [];
  for (const match of template.matchAll(PLACEHOLDER_PATTERN)) {
    const name = match[1];
    if (name !== undefined && name.length > 0) {
      names.push(name);
    }
  }
  return names;
}

/** جایگزینی placeholderهای یک متن با مقادیر `data`. */
export function renderTemplateText(
  template: string,
  data: Record<string, unknown>,
  options: RenderTemplateOptions = {},
): string {
  return template.replace(PLACEHOLDER_PATTERN, (_full, rawName: string) => {
    const name = rawName.trim();
    if (name.length === 0) {
      throw new InvalidTemplatePlaceholderError(rawName);
    }
    const value = lookupValue(data, name);
    if (value === undefined) {
      if (options.strict === true) {
        throw new MissingTemplatePlaceholderError(name);
      }
      return '';
    }
    return stringifyValue(value);
  });
}

/** رندر کامل یک قالب (عنوان و بدنه). */
export function renderTemplate(
  template: NotificationTemplate,
  data: Record<string, unknown>,
  options: RenderTemplateOptions = {},
): { title: string; body: string } {
  return {
    title: renderTemplateText(template.titleTemplate, data, options),
    body: renderTemplateText(template.bodyTemplate, data, options),
  };
}

/** یافتن مقدار placeholder با پشتیبانی از مسیر نقطه‌ای (`order.number`). */
function lookupValue(
  data: Record<string, unknown>,
  path: string,
): unknown {
  const segments = path.split('.');
  let current: unknown = data;
  for (const segment of segments) {
    if (typeof current !== 'object' || current === null) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

/** تبدیل مقدار placeholder به متن. */
function stringifyValue(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return JSON.stringify(value);
}

/** یافتن قالب یک نوع اعلان یا پرتاب TemplateNotFoundError. */
export function getTemplate(
  type: NotificationType,
  templates: Readonly<Record<string, NotificationTemplate>> =
    DEFAULT_NOTIFICATION_TEMPLATES,
): NotificationTemplate {
  const template = templates[type];
  if (template === undefined) {
    throw new TemplateNotFoundError(type);
  }
  return template;
}