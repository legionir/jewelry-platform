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

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 1000;
const DEFAULT_REMINDER_DAYS = 7;

export interface RunRenewalsDeps {
  subscriptionRepository: SubscriptionRepository;
  planRepository: PlanRepository;
  invoiceRepository: InvoiceRepository;
  clock: Clock;
  idGenerator: IdGenerator;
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
  };

  const due = await deps.subscriptionRepository.listDueForRenewal(now, reminderDays, limit);
  output.evaluated = due.length;

  for (const subscription of due) {
    if (subscription.status === 'trial') {
      if (subscription.trialEndsAt !== null && subscription.trialEndsAt.getTime() > now.getTime()) {
        output.reminders.push({
          subscriptionId: subscription.id,
          organizationId: subscription.organizationId,
          kind: 'trial_ending',
          dueAt: subscription.trialEndsAt,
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

    output.reminders.push({
      subscriptionId: subscription.id,
      organizationId: subscription.organizationId,
      kind: 'renewal_due',
      dueAt: subscription.currentPeriodEnd,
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
