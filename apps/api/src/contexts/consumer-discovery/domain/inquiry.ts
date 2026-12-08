/**
 * Consumer-discovery — استعلام مصرف‌کننده از فروشنده با SLA پاسخگویی.
 * ثبت استعلام فقط با رضایت صریح تماس (consentGiven) ممکن است.
 */
import { InquiryStateError, InvalidInquiryError } from './errors.js';

export const INQUIRY_SLA_HOURS = 48;
export const INQUIRY_SLA_MS = INQUIRY_SLA_HOURS * 60 * 60 * 1000;

export type InquiryStatus = 'new' | 'answered' | 'closed';

export interface Inquiry {
  readonly id: string;
  readonly sellerOrganizationId: string;
  readonly consumerKey: string;
  readonly listingRef: string | null;
  readonly message: string;
  readonly contact: string;
  readonly consentGiven: boolean;
  status: InquiryStatus;
  readonly createdAt: Date;
  readonly dueAt: Date;
  answeredAt: Date | null;
  answerMessage: string | null;
  closedAt: Date | null;
}

export function createInquiry(input: {
  id: string; sellerOrganizationId: string; consumerKey: string;
  listingRef?: string | null; message: string; contact: string;
  consentGiven: boolean; now: Date;
}): Inquiry {
  if (input.consentGiven !== true) {
    throw new InvalidInquiryError('ثبت استعلام نیازمند رضایت صریح تماس است.');
  }
  const message = input.message.trim();
  const contact = input.contact.trim();
  if (message.length < 2 || message.length > 2000) {
    throw new InvalidInquiryError('متن استعلام باید بین ۲ تا ۲۰۰۰ نویسه باشد.');
  }
  if (contact.length < 2 || contact.length > 200) {
    throw new InvalidInquiryError('راه تماس نامعتبر است.');
  }
  const listingRef = input.listingRef === undefined || input.listingRef === null ? null : input.listingRef.trim();
  if (listingRef !== null && (listingRef.length === 0 || listingRef.length > 200)) {
    throw new InvalidInquiryError('ارجاع آگهی نامعتبر است.');
  }
  return {
    id: input.id, sellerOrganizationId: input.sellerOrganizationId,
    consumerKey: input.consumerKey, listingRef, message, contact,
    consentGiven: true, status: 'new', createdAt: input.now,
    dueAt: new Date(input.now.getTime() + INQUIRY_SLA_MS),
    answeredAt: null, answerMessage: null, closedAt: null,
  };
}

export function answerInquiry(inquiry: Inquiry, input: { message: string; now: Date }): { withinSla: boolean } {
  if (inquiry.status !== 'new') {
    throw new InquiryStateError('فقط استعلام باز قابل پاسخ است.');
  }
  const message = input.message.trim();
  if (message.length < 2 || message.length > 2000) {
    throw new InvalidInquiryError('متن پاسخ باید بین ۲ تا ۲۰۰۰ نویسه باشد.');
  }
  inquiry.status = 'answered';
  inquiry.answeredAt = input.now;
  inquiry.answerMessage = message;
  return { withinSla: input.now.getTime() <= inquiry.dueAt.getTime() };
}

export function closeInquiry(inquiry: Inquiry, now: Date): void {
  if (inquiry.status === 'closed') {
    throw new InquiryStateError('استعلام قبلا بسته شده است.');
  }
  inquiry.status = 'closed';
  inquiry.closedAt = now;
}

export function isOverdue(inquiry: Inquiry, now: Date): boolean {
  return inquiry.status === 'new' && now.getTime() > inquiry.dueAt.getTime();
}
