/**
 * Notifications context — تست‌های واحد با repository/provider in-memory.
 *
 * پوشش:
 * - ارسال اعلان (ساخت entity، ذخیره، تحویل به provider)
 * - رندر قالب با placeholder
 * - فهرست اعلان‌ها با فیلتر unread و pagination
 * - علامت‌زدن یک اعلان به‌عنوان خوانده
 * - علامت‌زدن همهٔ اعلان‌ها به‌عنوان خوانده
 * - شمارش خوانده‌نشده‌ها
 * - جداسازی مستأجر (tenant isolation)
 * - InMemorySearchIndex: index / upsert / remove / search
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryNotificationRepository } from './infrastructure/in-memory.repositories.js';
import { FakeNotificationProvider } from './infrastructure/fake-notification-provider.js';
import { InMemorySearchIndex } from './infrastructure/in-memory-search-index.js';
import { sendNotification } from './application/send-notification.js';
import { listNotifications } from './application/list-notifications.js';
import { markNotificationRead } from './application/mark-read.js';
import { markAllNotificationsRead } from './application/mark-all-read.js';
import { getUnreadCount } from './application/get-unread-count.js';
import {
  createNotification,
  isUnread,
  markRead,
  markAllRead,
} from './domain/notification.js';
import {
  renderTemplate,
  getTemplate,
  extractPlaceholders,
  DEFAULT_NOTIFICATION_TEMPLATES,
  MissingTemplatePlaceholderError,
} from './domain/notification-template.js';
import {
  InvalidNotificationTypeError,
  NotificationNotFoundError,
  TemplateNotFoundError,
} from './domain/errors.js';
import type { Clock, IdGenerator } from './application/ports.js';

const ORG = 'org-1';
const OTHER_ORG = 'org-2';
const USER = 'user-1';

/** ساعت قطعی و قابل جلو بردن برای تست. */
function fixedClock(start = '2026-01-01T00:00:00Z'): Clock & { advance(ms: number): void } {
  let current = new Date(start).getTime();
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  };
}

/** تولیدکننده شناسهٔ ترتیبی برای تست. */
function sequentialIdGenerator(prefix = 'notif-'): IdGenerator {
  let counter = 0;
  return {
    generate: () => `${prefix}${(counter += 1)}`,
  };
}

interface Harness {
  repository: InMemoryNotificationRepository;
  provider: FakeNotificationProvider;
  clock: Clock & { advance(ms: number): void };
  idGenerator: IdGenerator;
}

function makeHarness(): Harness {
  return {
    repository: new InMemoryNotificationRepository(),
    provider: new FakeNotificationProvider(),
    clock: fixedClock(),
    idGenerator: sequentialIdGenerator(),
  };
}

describe('notifications — دامنهٔ entity', () => {
  it('ساخت اعلان با مقادیر پیش‌فرض', () => {
    const notification = createNotification({
      id: 'n-1',
      organizationId: ORG,
      userId: USER,
      type: 'order.received',
      title: '  سفارش ثبت شد  ',
      body: '  متن  ',
    });
    expect(notification.id).toBe('n-1');
    expect(notification.organizationId).toBe(ORG);
    expect(notification.userId).toBe(USER);
    expect(notification.title).toBe('سفارش ثبت شد');
    expect(notification.body).toBe('متن');
    expect(notification.data).toEqual({});
    expect(notification.readAt).toBeNull();
    expect(isUnread(notification)).toBe(true);
  });

  it('نوع اعلان نامعتبر خطا می‌دهد', () => {
    expect(() =>
      createNotification({
        id: 'n-2',
        organizationId: ORG,
        userId: null,
        type: 'unknown.type' as never,
        title: 'عنوان',
        body: 'بدنه',
      }),
    ).toThrow(InvalidNotificationTypeError);
  });

  it('markRead اعلان را خوانده می‌کند و تکرار آن بی‌اثر است', () => {
    const notification = createNotification({
      id: 'n-3',
      organizationId: ORG,
      userId: USER,
      type: 'order.received',
      title: 'عنوان',
      body: 'بدنه',
    });
    const read = markRead(notification, new Date('2026-01-02T00:00:00Z'));
    expect(isUnread(read)).toBe(false);
    expect(read.readAt?.toISOString()).toBe('2026-01-02T00:00:00.000Z');
    const again = markRead(read, new Date('2026-01-03T00:00:00Z'));
    expect(again.readAt?.toISOString()).toBe('2026-01-02T00:00:00.000Z');
  });

  it('markAllRead همهٔ اعلان‌ها را خوانده می‌کند', () => {
    const base = {
      organizationId: ORG,
      userId: USER,
      type: 'order.received' as const,
      title: 'عنوان',
      body: 'بدنه',
    };
    const notifications = [
      createNotification({ id: 'a', ...base }),
      createNotification({ id: 'b', ...base }),
    ];
    const read = markAllRead(notifications, new Date('2026-01-02T00:00:00Z'));
    expect(read.every((item) => !isUnread(item))).toBe(true);
  });
});

describe('notifications — رندر قالب', () => {
  it('placeholderها با داده جایگزین می‌شوند', () => {
    const template = getTemplate('order.received');
    const rendered = renderTemplate(template, { orderNumber: 'A-100', amount: '۵۰۰' });
    expect(rendered.title).toContain('A-100');
    expect(rendered.body).toContain('A-100');
    expect(rendered.body).toContain('۵۰۰');
    expect(rendered.title).not.toContain('{{');
  });

  it('placeholder ناشناخته در حالت غیر strict خالی می‌شود', () => {
    const template = getTemplate('order.received');
    const rendered = renderTemplate(template, { orderNumber: 'A-100' });
    expect(rendered.body).not.toContain('{{');
    expect(rendered.body).not.toContain('amount');
  });

  it('placeholder ناشناخته در حالت strict خطا می‌دهد', () => {
    const template = getTemplate('order.received');
    expect(() =>
      renderTemplate(template, { orderNumber: 'A-100' }, { strict: true }),
    ).toThrow(MissingTemplatePlaceholderError);
  });

  it('مسیر نقطه‌ای در data پشتیبانی می‌شود', () => {
    const template = {
      type: 'order.received' as const,
      titleTemplate: 'سفارش {{order.number}}',
      bodyTemplate: '{{order.number}}',
    };
    const rendered = renderTemplate(template, { order: { number: 'B-7' } });
    expect(rendered.title).toBe('سفارش B-7');
  });

  it('extractPlaceholders نام placeholderها را برمی‌گرداند', () => {
    const names = extractPlaceholders('{{a}} و {{ b.c }}');
    expect(names).toEqual(['a', 'b.c']);
  });

  it('قالب ناموجود خطا می‌دهد', () => {
    expect(() => getTemplate('missing.type' as never)).toThrow(TemplateNotFoundError);
  });

  it('همهٔ انواع اعلان قالب پیش‌فرض دارند', () => {
    for (const template of Object.values(DEFAULT_NOTIFICATION_TEMPLATES)) {
      expect(template.titleTemplate.length).toBeGreaterThan(0);
      expect(template.bodyTemplate.length).toBeGreaterThan(0);
    }
  });
});

describe('notifications — ارسال اعلان', () => {
  let h: Harness;

  beforeEach(() => {
    h = makeHarness();
  });

  it('اعلان ساخته، ذخیره و به provider تحویل می‌شود', async () => {
    const result = await sendNotification(
      {
        notificationRepository: h.repository,
        provider: h.provider,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      {
        organizationId: ORG,
        userId: USER,
        type: 'order.received',
        data: { orderNumber: 'A-100', amount: '۵۰۰' },
      },
    );
    expect(result.delivered).toBe(true);
    expect(result.notification.id).toBe('notif-1');
    expect(result.notification.readAt).toBeNull();
    expect(result.notification.title).toContain('A-100');

    const stored = await h.repository.findById(ORG, 'notif-1');
    expect(stored).not.toBeNull();
    expect(stored?.organizationId).toBe(ORG);

    expect(h.provider.sent).toHaveLength(1);
    expect(h.provider.sent[0]?.notificationId).toBe('notif-1');
    expect(h.provider.sent[0]?.channel).toBe('push');
  });

  it('با skipDelivery هیچ ارسالی انجام نمی‌شود', async () => {
    const result = await sendNotification(
      {
        notificationRepository: h.repository,
        provider: h.provider,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      {
        organizationId: ORG,
        userId: null,
        type: 'organization.announcement',
        data: { message: 'خبر مهم' },
        skipDelivery: true,
      },
    );
    expect(result.delivered).toBe(false);
    expect(h.provider.sent).toHaveLength(0);
  });

  it('کانال پشتیبانی‌نشده provider ارسال نمی‌کند', async () => {
    const provider = new FakeNotificationProvider({ channels: ['email'] });
    const result = await sendNotification(
      {
        notificationRepository: h.repository,
        provider,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      {
        organizationId: ORG,
        userId: USER,
        type: 'payment.received',
        data: { amount: '۱۰۰', reference: 'R-1' },
        channel: 'sms',
      },
    );
    expect(result.delivered).toBe(false);
    expect(provider.sent).toHaveLength(0);
  });
});

describe('notifications — فهرست اعلان‌ها', () => {
  let h: Harness;

  beforeEach(async () => {
    h = makeHarness();
    for (let index = 0; index < 3; index += 1) {
      await sendNotification(
        {
          notificationRepository: h.repository,
          provider: h.provider,
          idGenerator: h.idGenerator,
          clock: h.clock,
        },
        {
          organizationId: ORG,
          userId: USER,
          type: 'order.received',
          data: { orderNumber: `A-${index}`, amount: '۱۰۰' },
        },
      );
      h.clock.advance(1000);
    }
  });

  it('فهرست همهٔ اعلان‌های سازمان را برمی‌گرداند', async () => {
    const result = await listNotifications(
      { notificationRepository: h.repository },
      { organizationId: ORG },
    );
    expect(result.total).toBe(3);
    expect(result.items).toHaveLength(3);
    expect(result.limit).toBe(50);
    expect(result.offset).toBe(0);
  });

  it('فیلتر unreadOnly فقط خوانده‌نشده‌ها را برمی‌گرداند', async () => {
    const all = await listNotifications(
      { notificationRepository: h.repository },
      { organizationId: ORG },
    );
    const first = all.items[0];
    expect(first).toBeDefined();
    await markNotificationRead(
      { notificationRepository: h.repository, clock: h.clock },
      { organizationId: ORG, id: first?.id ?? '' },
    );

    const unread = await listNotifications(
      { notificationRepository: h.repository },
      { organizationId: ORG, unreadOnly: true },
    );
    expect(unread.total).toBe(2);
    expect(unread.items.every((item) => item.readAt === null)).toBe(true);
  });

  it('pagination با limit/offset کار می‌کند', async () => {
    const page = await listNotifications(
      { notificationRepository: h.repository },
      { organizationId: ORG, limit: 2, offset: 1 },
    );
    expect(page.items).toHaveLength(2);
    expect(page.total).toBe(3);
    expect(page.limit).toBe(2);
    expect(page.offset).toBe(1);
  });

  it('اعلان سازمان دیگر دیده نمی‌شود (tenant isolation)', async () => {
    const result = await listNotifications(
      { notificationRepository: h.repository },
      { organizationId: OTHER_ORG },
    );
    expect(result.total).toBe(0);
    expect(result.items).toHaveLength(0);
  });
});

describe('notifications — علامت‌زدن به‌عنوان خوانده', () => {
  let h: Harness;

  beforeEach(async () => {
    h = makeHarness();
    await sendNotification(
      {
        notificationRepository: h.repository,
        provider: h.provider,
        idGenerator: h.idGenerator,
        clock: h.clock,
      },
      {
        organizationId: ORG,
        userId: USER,
        type: 'order.received',
        data: { orderNumber: 'A-1', amount: '۱۰۰' },
      },
    );
  });

  it('markRead زمان خواندن را ثبت می‌کند', async () => {
    const result = await markNotificationRead(
      { notificationRepository: h.repository, clock: h.clock },
      { organizationId: ORG, id: 'notif-1' },
    );
    expect(result.notification.readAt).not.toBeNull();
    const stored = await h.repository.findById(ORG, 'notif-1');
    expect(stored?.readAt).not.toBeNull();
  });

  it('اعلان یافت‌نشده خطا می‌دهد', async () => {
    await expect(
      markNotificationRead(
        { notificationRepository: h.repository, clock: h.clock },
        { organizationId: ORG, id: 'missing' },
      ),
    ).rejects.toBeInstanceOf(NotificationNotFoundError);
  });

  it('اعلان سازمان دیگر قابل علامت‌زدن نیست (tenant isolation)', async () => {
    await expect(
      markNotificationRead(
        { notificationRepository: h.repository, clock: h.clock },
        { organizationId: OTHER_ORG, id: 'notif-1' },
      ),
    ).rejects.toBeInstanceOf(NotificationNotFoundError);
  });
});

describe('notifications — علامت‌زدن همه و شمارش', () => {
  let h: Harness;

  beforeEach(async () => {
    h = makeHarness();
    for (let index = 0; index < 3; index += 1) {
      await sendNotification(
        {
          notificationRepository: h.repository,
          provider: h.provider,
          idGenerator: h.idGenerator,
          clock: h.clock,
        },
        {
          organizationId: ORG,
          userId: USER,
          type: 'order.received',
          data: { orderNumber: `A-${index}`, amount: '۱۰۰' },
        },
      );
    }
  });

  it('markAllRead همهٔ اعلان‌های خوانده‌نشده را خوانده می‌کند', async () => {
    const result = await markAllNotificationsRead(
      { notificationRepository: h.repository, clock: h.clock },
      { organizationId: ORG },
    );
    expect(result.updatedCount).toBe(3);
    const unread = await getUnreadCount(
      { notificationRepository: h.repository },
      { organizationId: ORG },
    );
    expect(unread.unreadCount).toBe(0);
  });

  it('getUnreadCount تعداد خوانده‌نشده‌ها را برمی‌گرداند', async () => {
    const before = await getUnreadCount(
      { notificationRepository: h.repository },
      { organizationId: ORG },
    );
    expect(before.unreadCount).toBe(3);

    await markNotificationRead(
      { notificationRepository: h.repository, clock: h.clock },
      { organizationId: ORG, id: 'notif-1' },
    );

    const after = await getUnreadCount(
      { notificationRepository: h.repository },
      { organizationId: ORG },
    );
    expect(after.unreadCount).toBe(2);
  });

  it('شمارش برای سازمان دیگر صفر است (tenant isolation)', async () => {
    const result = await getUnreadCount(
      { notificationRepository: h.repository },
      { organizationId: OTHER_ORG },
    );
    expect(result.unreadCount).toBe(0);
  });
});

describe('notifications — InMemorySearchIndex', () => {
  it('index سند را ثبت می‌کند و search آن را پیدا می‌کند', async () => {
    const index = new InMemorySearchIndex();
    await index.index({
      collection: 'catalog',
      id: 'sku-1',
      text: 'طلای ۱۸ عیار انگشتر نقره‌ای',
    });
    expect(index.size).toBe(1);
    const hits = await index.search({ text: 'انگشتر' });
    expect(hits).toHaveLength(1);
    expect(hits[0]?.id).toBe('sku-1');
    expect(hits[0]?.collection).toBe('catalog');
    expect(hits[0]?.score).toBeGreaterThan(0);
  });

  it('upsert چند سند را ثبت و به‌روزرسانی می‌کند', async () => {
    const index = new InMemorySearchIndex();
    await index.upsert([
      { collection: 'catalog', id: 'sku-1', text: 'انگشتر طلا' },
      { collection: 'catalog', id: 'sku-2', text: 'گردنبند طلا' },
    ]);
    expect(index.size).toBe(2);
    await index.upsert([
      { collection: 'catalog', id: 'sku-1', text: 'انگشتر نقره' },
    ]);
    expect(index.size).toBe(2);
    const hits = await index.search({ text: 'نقره' });
    expect(hits).toHaveLength(1);
    expect(hits[0]?.id).toBe('sku-1');
  });

  it('remove سند را حذف می‌کند', async () => {
    const index = new InMemorySearchIndex();
    await index.index({ collection: 'catalog', id: 'sku-1', text: 'انگشتر طلا' });
    await index.remove('catalog', 'sku-1');
    expect(index.size).toBe(0);
    const hits = await index.search({ text: 'انگشتر' });
    expect(hits).toHaveLength(0);
  });

  it('search با فیلتر collection و pagination کار می‌کند', async () => {
    const index = new InMemorySearchIndex();
    await index.upsert([
      { collection: 'catalog', id: 'sku-1', text: 'انگشتر طلا' },
      { collection: 'party', id: 'party-1', text: 'انگشتر طلا' },
    ]);
    const onlyCatalog = await index.search({ text: 'انگشتر', collections: ['catalog'] });
    expect(onlyCatalog).toHaveLength(1);
    expect(onlyCatalog[0]?.collection).toBe('catalog');

    const paged = await index.search({ text: 'انگشتر', limit: 1, offset: 1 });
    expect(paged).toHaveLength(1);
  });

  it('جست‌وجوی بدون نتیجه آرایهٔ خالی برمی‌گرداند', async () => {
    const index = new InMemorySearchIndex();
    await index.index({ collection: 'catalog', id: 'sku-1', text: 'انگشتر طلا' });
    const hits = await index.search({ text: 'ساعت' });
    expect(hits).toHaveLength(0);
  });
});
