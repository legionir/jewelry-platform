/**
 * Billing context — use case «دور تمدید اشتراک‌ها».
 *
 * برای اشتراک‌هایی که تا `withinDays` روز آینده به پایان trial یا دورهٔ جاری
 * می‌رسند:
 * - trial در حال پایان: یادآوری `trial_ending` در خروجی.
 * - active در حال پایان: یادآوری `renewal_due` + صدور فاکتور دورهٔ بعد
 *   (به قیمت فعلی پلن؛ قیمت قفل‌شدهٔ اشتراک هم به‌روز می‌شود) در صورت نبود
 *   فاکتور باز برای همین دوره.
 * - active با cancelAtPeriodEnd که دوره‌اش تمام شده: canceled.
 *
 * idempotent است: اجرای دوباره در همان بازه فاکتور تکراری صادر نمی‌کند.
 */

import { transition } from '../domain/subscription.js';
import type { InvoiceRepository, PlanRepository, Clock, IdGenerator, SubscriptionRepository } from './ports.js';
import { issueInvoiceUseCase } from './issue-invoice.js';
import { applyDuePlanPriceChanges, type AppliedPriceChange } from './plan-price-schedule.js';
import { sendNotification } from '../../notifications/application/send-notification.js';
import type {
  NotificationProvider,
  NotificationRepository,
  TemplateRegistry,
} from '../../notifications/application/ports.js';
import { publishOutbox } from '../../outbox/application/publish-outbox.js';
import type { OutboxRepository } from '../../outbox/application/ports.js';

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 1000;
const DEFAULT_REMINDER_DAYS = 7;

export interface RunRenewalsDeps {
  subscriptionRepository: SubscriptionRepository;
  planRepository: PlanRepository;
  invoiceRepository: InvoiceRepository;
  clock: Clock;
  idGenerator: IdGenerator;
  /**
   * اختیاری: اگر داده شود، هر یادآوری به‌صورت اعلان سازمانی
   * (`billing.reminder`, userId=null) ثبت می‌شود؛ یک‌بار برای هر
   * (اشتراک، نوع، سررسید) و در اجرای بعدی تکرار نمی‌شود.
   */
  notifications?: {
    notificationRepository: NotificationRepository;
    provider: NotificationProvider;
    templates?: TemplateRegistry;
  };
  /**
   * اختیاری: اگر داده شود، هر یادآوری تازه یک پیام outbox با موضوع
   * `billing.reminder` هم منتشر می‌کند تا worker بیرونی (webhook) آن را
   * با retry/backoff واقعاً تحویل دهد. یادآوری تکراری (dedup) پیام جدید
   * منتشر نمی‌کند.
   */
  outbox?: { outboxRepository: OutboxRepository };
}

export interface RunRenewalsInput {
  limit?: number;
  reminderDays?: number;
}

export interface RunRenewalsOutput {
  evaluated: number;
  reminders: Array<{
    subscriptionId: string;
    organizationId: string;
    kind: 'trial_ending' | 'renewal_due';
    dueAt: Date;
    /** شناسهٔ اعلان ثبت‌شده (وقتی notifications تزریق شده باشد). */
    notificationId: string | null;
    /** شناسهٔ پیام outbox تحویل بیرونی (وقتی outbox تزریق شده باشد). */
    outboxMessageId: string | null;
  }>;
  invoicesIssued: Array<{
    subscriptionId: string;
    organizationId: string;
    invoiceId: string;
    number: string;
    amountRial: number;
    dueAt: Date | null;
  }>;
  canceled: Array<{ subscriptionId: string; organizationId: string }>;
  /** قیمت‌های زمان‌بندی‌شده‌ای که در این دور به اعتبار رسیدند و اعمال شدند. */
  pricesApplied: AppliedPriceChange[];
}

export async function runSubscriptionRenewals(
  deps: RunRenewalsDeps,
  input: RunRenewalsInput = {},
): Promise<RunRenewalsOutput> {
  const now = deps.clock.now();
  const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  const reminderDays = Math.min(Math.max(input.reminderDays ?? DEFAULT_REMINDER_DAYS, 0), 60);
  const output: RunRenewalsOutput = {
    evaluated: 0,
    reminders: [],
    invoicesIssued: [],
    canceled: [],
    pricesApplied: [],
  };

  // ابتدا قیمت‌های زمان‌بندی‌شدهٔ سررسیدشده را اعمال کن تا فاکتورهای همین دور
  // با قیمت جدید صادر شوند.
  output.pricesApplied = await applyDuePlanPriceChanges(
    { planRepository: deps.planRepository },
    now,
  );

  const due = await deps.subscriptionRepository.listDueForRenewal(now, reminderDays, limit);
  output.evaluated = due.length;

  for (const subscription of due) {
    if (subscription.status === 'trial') {
      if (subscription.trialEndsAt !== null && subscription.trialEndsAt.getTime() > now.getTime()) {
        const kind = 'trial_ending' as const;
        const delivered = await deliverReminder(deps, {
          subscriptionId: subscription.id,
          organizationId: subscription.organizationId,
          kind,
          dueAt: subscription.trialEndsAt,
        });
        output.reminders.push({
          subscriptionId: subscription.id,
          organizationId: subscription.organizationId,
          kind,
          dueAt: subscription.trialEndsAt,
          notificationId: delivered.notificationId,
          outboxMessageId: delivered.outboxMessageId,
        });
      }
      continue;
    }
    if (subscription.status !== 'active' || subscription.currentPeriodEnd === null) continue;

    if (subscription.currentPeriodEnd.getTime() <= now.getTime()) {
      if (subscription.cancelAtPeriodEnd === true) {
        const canceled = transition(subscription, 'CANCEL_REQUESTED', { now });
        await deps.subscriptionRepository.update(canceled);
        output.canceled.push({
          subscriptionId: subscription.id,
          organizationId: subscription.organizationId,
        });
      }
      continue;
    }

    const reminderKind = 'renewal_due' as const;
    const renewed = await deliverReminder(deps, {
      subscriptionId: subscription.id,
      organizationId: subscription.organizationId,
      kind: reminderKind,
      dueAt: subscription.currentPeriodEnd,
    });
    output.reminders.push({
      subscriptionId: subscription.id,
      organizationId: subscription.organizationId,
      kind: reminderKind,
      dueAt: subscription.currentPeriodEnd,
      notificationId: renewed.notificationId,
      outboxMessageId: renewed.outboxMessageId,
    });

    const invoices = await deps.invoiceRepository.findBySubscription(subscription.id);
    const periodStart = subscription.currentPeriodStart?.getTime() ?? 0;
    const hasOpenForPeriod = invoices.some(
      (invoice) =>
        (invoice.status === 'issued' || invoice.status === 'overdue') &&
        invoice.issuedAt !== null &&
        invoice.issuedAt.getTime() >= periodStart,
    );
    if (hasOpenForPeriod) continue;

    const plan = await deps.planRepository.findById(subscription.planId);
    if (plan === null) continue;

    const issued = await issueInvoiceUseCase(
      {
        invoiceRepository: deps.invoiceRepository,
        subscriptionRepository: deps.subscriptionRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: subscription.organizationId,
        subscriptionId: subscription.id,
        amountRial: plan.priceRial,
        dueAt: subscription.currentPeriodEnd,
      },
    );
    output.invoicesIssued.push({
      subscriptionId: subscription.id,
      organizationId: subscription.organizationId,
      invoiceId: issued.id,
      number: issued.number,
      amountRial: issued.amountRial,
      dueAt: issued.dueAt,
    });

    if (subscription.priceRial !== plan.priceRial) {
      await deps.subscriptionRepository.update({
        ...subscription,
        priceRial: plan.priceRial,
        updatedAt: now,
      });
    }
  }

  return output;
}

/** برچسب فارسی نوع یادآوری برای متن اعلان. */
const REMINDER_LABEL: Record<'trial_ending' | 'renewal_due', string> = {
  trial_ending: 'پایان دورهٔ آزمایشی',
  renewal_due: 'تمدید اشتراک',
};

/**
 * ثبت یادآوری به‌صورت اعلان سازمانی (broadcast) با dedupe بر اساس
 * (subscriptionId, kind, dueAt). اگر notifications تزریق نشده باشد null
 * برمی‌گرداند. خطای provider باعث شکست دور تمدید نمی‌شود چون اعلان پیش از
 * ارسال بیرونی در repository ذخیره شده است.
 */
async function deliverReminder(
  deps: RunRenewalsDeps,
  reminder: {
    subscriptionId: string;
    organizationId: string;
    kind: 'trial_ending' | 'renewal_due';
    dueAt: Date;
  },
): Promise<{ notificationId: string | null; outboxMessageId: string | null }> {
  const notifications = deps.notifications;
  if (notifications === undefined) return { notificationId: null, outboxMessageId: null };
  const dueAtIso = reminder.dueAt.toISOString();
  const recent = await notifications.notificationRepository.list(reminder.organizationId, {
    limit: 100,
    offset: 0,
  });
  const existing = recent.items.find(
    (item) =>
      item.type === 'billing.reminder' &&
      item.data.subscriptionId === reminder.subscriptionId &&
      item.data.kind === reminder.kind &&
      item.data.dueAt === dueAtIso,
  );
  if (existing !== undefined) return { notificationId: existing.id, outboxMessageId: null };

  const dueLabel = dueAtIso.slice(0, 10);
  const message =
    reminder.kind === 'trial_ending'
      ? `دورهٔ آزمایشی اشتراک شما در تاریخ ${dueLabel} پایان می‌یابد. برای ادامهٔ استفاده، اشتراک را تمدید کنید.`
      : `دورهٔ جاری اشتراک شما در تاریخ ${dueLabel} به پایان می‌رسد. لطفاً فاکتور تمدید را پیش از سررسید پرداخت کنید.`;
  const sent = await sendNotification(
    {
      notificationRepository: notifications.notificationRepository,
      provider: notifications.provider,
      idGenerator: deps.idGenerator,
      clock: deps.clock,
      ...(notifications.templates !== undefined ? { templates: notifications.templates } : {}),
    },
    {
      organizationId: reminder.organizationId,
      userId: null,
      type: 'billing.reminder',
      data: {
        subscriptionId: reminder.subscriptionId,
        kind: reminder.kind,
        dueAt: dueAtIso,
        reminderKind: REMINDER_LABEL[reminder.kind],
        message,
      },
    },
  );
  let outboxMessageId: string | null = null;
  if (deps.outbox !== undefined) {
    const published = await publishOutbox(
      {
        outboxRepository: deps.outbox.outboxRepository,
        clock: deps.clock,
        idGenerator: deps.idGenerator,
      },
      {
        organizationId: reminder.organizationId,
        topic: 'billing.reminder',
        eventType: `billing.reminder.${reminder.kind}`,
        payload: {
          notificationId: sent.notification.id,
          organizationId: reminder.organizationId,
          subscriptionId: reminder.subscriptionId,
          kind: reminder.kind,
          dueAt: dueAtIso,
          title: sent.notification.title,
          body: sent.notification.body,
        },
        correlationId: reminder.subscriptionId,
      },
    );
    outboxMessageId = published.messageId;
  }
  return { notificationId: sent.notification.id, outboxMessageId };
}
