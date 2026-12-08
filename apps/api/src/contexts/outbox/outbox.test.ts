/**
 * Outbox context — تست‌های واحد با repositoryهای in-memory.
 *
 * پوشش: ایجاد پیام خارج، پردازش، markSent/markFailed، فقط pending قابل پردازش،
 * ایجاد پیام داخل، markProcessed، یکتایی message_id.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  InMemoryOutboxRepository,
  InMemoryInboxRepository,
} from './infrastructure/in-memory.repositories.js';
import { publishOutbox } from './application/publish-outbox.js';
import { processOutbox } from './application/process-outbox.js';
import { consumeInbox } from './application/consume-inbox.js';
import { OutboxStatus, createOutboxMessage, markSent, markFailed } from './domain/outbox-message.js';
import { createInboxMessage, markProcessed } from './domain/inbox-message.js';
import type { Clock } from './application/ports.js';

/** ساعت قطعی برای تست. */
function fixedClock(start = new Date('2026-01-01T00:00:00Z')): Clock & { advance(ms: number): void } {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  };
}

/** تولیدکننده شناسه قطعی برای تست. */
function sequentialIdGenerator(prefix = 'outbox-'): { generate(): string } {
  let counter = 0;
  return {
    generate: () => `${prefix}${(counter += 1)}`,
  };
}

const ORG = 'org-1';

describe('outbox — پیام خارج', () => {
  let repo: InMemoryOutboxRepository;
  let clock: Clock & { advance(ms: number): void };
  let idGenerator: { generate(): string };

  beforeEach(() => {
    repo = new InMemoryOutboxRepository();
    clock = fixedClock();
    idGenerator = sequentialIdGenerator();
  });

  it('ایجاد پیام خارج با وضعیت pending', async () => {
    const result = await publishOutbox(
      {
        outboxRepository: repo,
        clock,
        idGenerator,
      },
      {
        organizationId: ORG,
        topic: 'order.created',
        eventType: 'order.created',
        payload: { orderId: 'ord-1' },
      },
    );

    expect(result.status).toBe('pending');
    expect(result.messageId).toBeDefined();
    expect(result.createdAt).toBeInstanceOf(Date);

    const stored = await repo.findById(result.messageId);
    expect(stored).not.toBeNull();
    expect(stored?.status).toBe(OutboxStatus.Pending);
    expect(stored?.topic).toBe('order.created');
    expect(stored?.attempts).toBe(0);
    expect(stored?.processedAt).toBeNull();
  });

  it('فقط پیام‌های pending در listPending ظاهر می‌شوند', async () => {
    await publishOutbox(
      { outboxRepository: repo, clock, idGenerator },
      { organizationId: ORG, topic: 'a', eventType: 'a.happened', payload: {} },
    );
    await publishOutbox(
      { outboxRepository: repo, clock, idGenerator },
      { organizationId: ORG, topic: 'b', eventType: 'b.happened', payload: {} },
    );

    const list = await repo.listPending();
    expect(list.total).toBe(2);
    expect(list.items.every((m) => m.status === OutboxStatus.Pending)).toBe(true);
  });

  it('markSent وضعیت را به sent تغییر می‌دهد (idempotent)', async () => {
    const message = createOutboxMessage({
      id: 'msg-1',
      organizationId: ORG,
      topic: 't',
      eventType: 't.happened',
      payload: {},
    });
    await repo.create(message);

    const sent = markSent(message, clock.now());
    await repo.update(sent);

    const stored = await repo.findById('msg-1');
    expect(stored?.status).toBe(OutboxStatus.Sent);
    expect(stored?.processedAt).not.toBeNull();

    // idempotent: دوباره markSent تغییر نمی‌دهد.
    const again = markSent(stored!, clock.now());
    expect(again.attempts).toBe(0);
  });

  it('markFailed وضعیت را به failed تغییر می‌دهد و attempts افزایش می‌یابد', async () => {
    const message = createOutboxMessage({
      id: 'msg-1',
      organizationId: ORG,
      topic: 't',
      eventType: 't.happened',
      payload: {},
    });
    await repo.create(message);

    const failed = markFailed(message, clock.now());
    await repo.update(failed);

    const stored = await repo.findById('msg-1');
    expect(stored?.status).toBe(OutboxStatus.Failed);
    expect(stored?.attempts).toBe(1);
    expect(stored?.processedAt).not.toBeNull();
  });

  it('process-outbox فقط pending و available_at <= now را پردازش می‌کند', async () => {
    // پیام قابل پردازش (available_at در حال حاضر).
    await publishOutbox(
      { outboxRepository: repo, clock, idGenerator },
      { organizationId: ORG, topic: 'ready', eventType: 'ready.happened', payload: {} },
    );

    // پیام در آینده (available_at بعد از now) — نباید پردازش شود.
    clock.advance(60000);
    await publishOutbox(
      { outboxRepository: repo, clock, idGenerator },
      { organizationId: ORG, topic: 'future', eventType: 'future.happened', payload: {}, availableAt: new Date(clock.now().getTime() + 60000) },
    );

    const sentMessages: string[] = [];
    const result = await processOutbox(
      {
        outboxRepository: repo,
        clock,
        sendMessage: async (message) => {
          sentMessages.push(message.topic);
        },
      },
    );

    expect(result.processed).toBe(1);
    expect(result.sent).toBe(1);
    expect(result.failed).toBe(0);
    expect(result.retried).toBe(0);
    expect(sentMessages).toEqual(['ready']);

    const future = await repo.listPending();
    expect(future.items.find((m) => m.topic === 'future')).not.toBeUndefined();
  });

  it('process-outbox خطا یعنی retry (نه failed نهایی)', async () => {
    const published = await publishOutbox(
      { outboxRepository: repo, clock, idGenerator },
      { organizationId: ORG, topic: 'fail', eventType: 'fail.happened', payload: {} },
    );

    const result = await processOutbox(
      {
        outboxRepository: repo,
        clock,
        sendMessage: async () => {
          throw new Error('bus down');
        },
      },
    );

    expect(result.processed).toBe(0);
    expect(result.sent).toBe(0);
    expect(result.failed).toBe(0);
    expect(result.retried).toBe(1);

    const stored = await repo.findById(published.messageId);
    expect(stored?.status).toBe(OutboxStatus.Pending);
    expect(stored?.attempts).toBe(1);
    expect(stored!.availableAt.getTime()).toBeGreaterThan(clock.now().getTime());
  });

  it('process-outbox بعد از اتمام تلاش‌ها failed نهایی می‌شود', async () => {
    const published = await publishOutbox(
      { outboxRepository: repo, clock, idGenerator },
      { organizationId: ORG, topic: 'fail', eventType: 'fail.happened', payload: {} },
    );

    const result = await processOutbox(
      {
        outboxRepository: repo,
        clock,
        maxAttempts: 1,
        sendMessage: async () => {
          throw new Error('bus down');
        },
      },
    );

    expect(result.processed).toBe(1);
    expect(result.sent).toBe(0);
    expect(result.failed).toBe(1);
    expect(result.retried).toBe(0);

    const stored = await repo.findById(published.messageId);
    expect(stored?.status).toBe(OutboxStatus.Failed);
    expect(stored?.attempts).toBe(1);
  });
});

describe('inbox — پیام داخل', () => {
  let repo: InMemoryInboxRepository;
  let clock: Clock & { advance(ms: number): void };

  beforeEach(() => {
    repo = new InMemoryInboxRepository();
    clock = fixedClock();
  });

  it('ایجاد پیام داخل و markProcessed', async () => {
    const message = createInboxMessage({
      id: 'in-1',
      messageId: 'msg-uuid-1',
      topic: 'order.created',
      payload: { orderId: 'ord-1' },
    });
    await repo.create(message);

    const processed = markProcessed(message, clock.now());
    await repo.update(processed);

    const stored = await repo.findById('in-1');
    expect(stored?.processedAt).not.toBeNull();

    // idempotent: دوباره markProcessed تغییر نمی‌دهد.
    const again = markProcessed(stored!, clock.now());
    expect(again.processedAt).toBe(processed.processedAt);
  });

  it('message_id یکتا است (findByMessageId)', async () => {
    await repo.create(
      createInboxMessage({
        id: 'in-1',
        messageId: 'msg-unique',
        topic: 't',
        payload: {},
      }),
    );

    const found = await repo.findByMessageId('msg-unique');
    expect(found).not.toBeNull();
    expect(found?.id).toBe('in-1');

    const notFound = await repo.findByMessageId('msg-missing');
    expect(notFound).toBeNull();
  });

  it('listUnprocessed فقط پیام‌های غیرپردازش شده را برمی‌گرداند', async () => {
    await repo.create(createInboxMessage({ id: 'in-1', messageId: 'm1', topic: 't', payload: {} }));
    await repo.create(createInboxMessage({ id: 'in-2', messageId: 'm2', topic: 't', payload: {} }));

    const list = await repo.listUnprocessed();
    expect(list.total).toBe(2);

    const found = await repo.findById('in-1');
    expect(found).not.toBeNull();
    const processed = markProcessed(found!, clock.now());
    await repo.update(processed);

    const unprocessed = await repo.listUnprocessed();
    expect(unprocessed.total).toBe(1);
    expect(unprocessed.items[0]?.id).toBe('in-2');
  });

  it('consume-inbox همه پیام‌های غیرپردازش شده را markProcessed می‌کند', async () => {
    await repo.create(createInboxMessage({ id: 'in-1', messageId: 'm1', topic: 't', payload: {} }));
    await repo.create(createInboxMessage({ id: 'in-2', messageId: 'm2', topic: 't', payload: {} }));

    const result = await consumeInbox({
      inboxRepository: repo,
      clock,
    });

    expect(result.processed).toBe(2);

    const unprocessed = await repo.listUnprocessed();
    expect(unprocessed.total).toBe(0);
  });
});
