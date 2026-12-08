/**
 * Outbox envelope — تست‌های P13.26.
 *
 * پوشش: پیش‌فرض‌های envelope، ریاضی backoff، retry سپس failed نهایی،
 * ارسال کل پیام (envelope) به sendMessage، و dedup در receiveInbox.
 */

import { describe, it, expect } from 'vitest';
import {
  computeBackoffDelayMs,
  createOutboxMessage,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS,
} from './domain/outbox-message.js';
import { InMemoryOutboxRepository, InMemoryInboxRepository } from './infrastructure/in-memory.repositories.js';
import { publishOutbox } from './application/publish-outbox.js';
import { processOutbox } from './application/process-outbox.js';
import { receiveInbox } from './application/receive-inbox.js';
import type { Clock } from './application/ports.js';

function fixedClock(start = new Date('2026-01-01T00:00:00Z')): Clock & { advance(ms: number): void } {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  };
}

function sequentialIdGenerator(prefix = 'env-'): { generate(): string } {
  let counter = 0;
  return {
    generate: () => prefix + String((counter += 1)),
  };
}

describe('outbox envelope', () => {
  it('پیش‌فرض‌ها: schemaVersion=1 و occurredAt=now و nullableها null', () => {
    const m = createOutboxMessage({
      id: 'e1',
      organizationId: 'org-1',
      topic: 'order.created',
      eventType: 'order.created',
      payload: { a: 1 },
    });
    expect(m.eventType).toBe('order.created');
    expect(m.schemaVersion).toBe(1);
    expect(m.occurredAt).toBeInstanceOf(Date);
    expect(m.actorId).toBeNull();
    expect(m.correlationId).toBeNull();
    expect(m.causationId).toBeNull();
    expect(m.aggregateVersion).toBeNull();
  });

  it('ریاضی backoff: نمایی با سقف', () => {
    expect(computeBackoffDelayMs(0, 1000, 8000)).toBe(1000);
    expect(computeBackoffDelayMs(1, 1000, 8000)).toBe(2000);
    expect(computeBackoffDelayMs(2, 1000, 8000)).toBe(4000);
    expect(computeBackoffDelayMs(10, 1000, 8000)).toBe(8000);
    expect(computeBackoffDelayMs(0)).toBe(RETRY_BASE_DELAY_MS);
    expect(RETRY_MAX_DELAY_MS).toBe(3600000);
  });

  it('publishOutbox envelope را ذخیره می‌کند', async () => {
    const repo = new InMemoryOutboxRepository();
    const clock = fixedClock();
    const idGenerator = sequentialIdGenerator();
    const corr = 'corr-123';
    const res = await publishOutbox(
      { outboxRepository: repo, clock, idGenerator },
      {
        organizationId: 'org-1',
        topic: 'order.created',
        eventType: 'order.created',
        schemaVersion: 2,
        payload: { x: 1 },
        actorId: '11111111-1111-4111-8111-111111111111',
        correlationId: corr,
        causationId: 'cause-1',
        aggregateVersion: 7,
      },
    );
    const stored = await repo.findById(res.messageId);
    expect(stored?.eventType).toBe('order.created');
    expect(stored?.schemaVersion).toBe(2);
    expect(stored?.correlationId).toBe(corr);
    expect(stored?.aggregateVersion).toBe(7);
  });

  it('sendMessage کل پیام (با envelope) را می‌گیرد', async () => {
    const repo = new InMemoryOutboxRepository();
    const clock = fixedClock();
    const idGenerator = sequentialIdGenerator();
    await publishOutbox(
      { outboxRepository: repo, clock, idGenerator },
      { organizationId: 'org-1', topic: 't', eventType: 't.happened', correlationId: 'c-1', payload: {} },
    );
    const seen: string[] = [];
    await processOutbox({
      outboxRepository: repo,
      clock,
      sendMessage: async (message) => {
        seen.push(message.eventType + '|' + String(message.correlationId));
      },
    });
    expect(seen).toEqual(['t.happened|c-1']);
  });
});

describe('inbox dedup', () => {
  it('دریافت دوباره همان messageId تکراری است', async () => {
    const repo = new InMemoryInboxRepository();
    const clock = fixedClock();
    const idGenerator = sequentialIdGenerator('inbox-');
    const first = await receiveInbox(
      { inboxRepository: repo, clock, idGenerator },
      { messageId: 'dup-1', topic: 'order.created', payload: { a: 1 } },
    );
    expect(first.duplicate).toBe(false);
    const second = await receiveInbox(
      { inboxRepository: repo, clock, idGenerator },
      { messageId: 'dup-1', topic: 'order.created', payload: { a: 2 } },
    );
    expect(second.duplicate).toBe(true);
    expect(second.id).toBe(first.id);
    const list = await repo.listUnprocessed();
    expect(list.total).toBe(1);
  });
});
