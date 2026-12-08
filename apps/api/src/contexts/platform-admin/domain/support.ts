/**
 * Platform-admin — تیکت پشتیبانی سازمان‌ها با ردپای حسابرسی داخلی.
 * هر تغییر وضعیت با عامل و زمان ثبت می‌شود (auditدار موقت تا سامانه audit مرکزی).
 */
import { InvalidSupportError, SupportStateError } from './errors.js';

export type SupportTicketStatus = 'open' | 'in-progress' | 'resolved';

export interface SupportTrailEntry {
  readonly at: Date;
  readonly actorOrg: string;
  readonly action: string;
  readonly note: string | null;
}

export interface SupportTicket {
  readonly id: string;
  readonly organizationId: string;
  readonly subject: string;
  readonly message: string;
  readonly priority: 'low' | 'normal' | 'high';
  status: SupportTicketStatus;
  assignee: string | null;
  resolution: string | null;
  readonly trail: SupportTrailEntry[];
  readonly createdAt: Date;
  updatedAt: Date;
}

export function openSupportTicket(input: {
  id: string; organizationId: string; subject: string; message: string;
  priority?: string | null; now: Date;
}): SupportTicket {
  const subject = input.subject.trim();
  const message = input.message.trim();
  if (subject.length < 5 || subject.length > 200) {
    throw new InvalidSupportError('موضوع باید بین ۵ تا ۲۰۰ نویسه باشد.');
  }
  if (message.length < 10 || message.length > 5000) {
    throw new InvalidSupportError('متن تیکت باید بین ۱۰ تا ۵۰۰۰ نویسه باشد.');
  }
  const priority = input.priority ?? 'normal';
  if (priority !== 'low' && priority !== 'normal' && priority !== 'high') {
    throw new InvalidSupportError('اولویت نامعتبر است.');
  }
  return {
    id: input.id, organizationId: input.organizationId, subject, message, priority,
    status: 'open', assignee: null, resolution: null,
    trail: [{ at: input.now, actorOrg: input.organizationId, action: 'opened', note: null }],
    createdAt: input.now, updatedAt: input.now,
  };
}

export function noteSupportTicket(ticket: SupportTicket, input: { actorOrg: string; message: string; now: Date }): void {
  if (ticket.status === 'resolved') {
    throw new SupportStateError('تیکت بسته شده قابل یادداشت نیست.');
  }
  const message = input.message.trim();
  if (message.length < 2 || message.length > 2000) {
    throw new InvalidSupportError('متن یادداشت باید بین ۲ تا ۲۰۰۰ نویسه باشد.');
  }
  if (ticket.status === 'open') ticket.status = 'in-progress';
  ticket.trail.push({ at: input.now, actorOrg: input.actorOrg, action: 'noted', note: message });
  ticket.updatedAt = input.now;
}

export function resolveSupportTicket(ticket: SupportTicket, input: { actorOrg: string; resolution: string; now: Date }): void {
  if (ticket.status === 'resolved') {
    throw new SupportStateError('تیکت قبلا بسته شده است.');
  }
  const resolution = input.resolution.trim();
  if (resolution.length < 5 || resolution.length > 2000) {
    throw new InvalidSupportError('متن رفع باید بین ۵ تا ۲۰۰۰ نویسه باشد.');
  }
  ticket.status = 'resolved';
  ticket.resolution = resolution;
  ticket.trail.push({ at: input.now, actorOrg: input.actorOrg, action: 'resolved', note: resolution });
  ticket.updatedAt = input.now;
}
