/**
 * Consumer-discovery — گزارش تخلف و بررسی آن.
 * بررسی نهایی سطح پلتفرم در فاز platform_admin می‌آید؛ فعلا فروشنده
 * گزارش‌های مربوط به سازمان خودش را می‌بیند و تعیین‌تکلیف می‌کند.
 */
import { InvalidModerationError } from './errors.js';

export const MODERATION_TARGETS = ['seller', 'listing', 'inquiry'] as const;
export type ModerationTargetType = (typeof MODERATION_TARGETS)[number];

export function isModerationTarget(value: string): value is ModerationTargetType {
  return (MODERATION_TARGETS as readonly string[]).includes(value);
}

export type ModerationStatus = 'pending' | 'actioned' | 'dismissed';

export interface ModerationReport {
  readonly id: string;
  readonly targetType: ModerationTargetType;
  readonly targetOrgId: string;
  readonly targetId: string;
  readonly reason: string;
  readonly reporterContact: string | null;
  status: ModerationStatus;
  readonly createdAt: Date;
  reviewedAt: Date | null;
}

export function submitModerationReport(input: {
  id: string; targetType: string; targetOrgId: string; targetId: string;
  reason: string; reporterContact?: string | null; now: Date;
}): ModerationReport {
  if (!isModerationTarget(input.targetType)) {
    throw new InvalidModerationError('نوع هدف نامعتبر است: ' + input.targetType);
  }
  const reason = input.reason.trim();
  if (reason.length < 10 || reason.length > 1000) {
    throw new InvalidModerationError('دلیل گزارش باید بین ۱۰ تا ۱۰۰۰ نویسه باشد.');
  }
  if (input.targetOrgId.trim().length === 0 || input.targetId.trim().length > 200 || input.targetId.trim().length === 0) {
    throw new InvalidModerationError('هدف گزارش نامعتبر است.');
  }
  const contact = input.reporterContact === undefined || input.reporterContact === null ? null : input.reporterContact.trim();
  if (contact !== null && (contact.length === 0 || contact.length > 200)) {
    throw new InvalidModerationError('راه تماس گزارش‌دهنده نامعتبر است.');
  }
  return {
    id: input.id, targetType: input.targetType, targetOrgId: input.targetOrgId,
    targetId: input.targetId.trim(), reason, reporterContact: contact,
    status: 'pending', createdAt: input.now, reviewedAt: null,
  };
}

export function reviewModerationReport(report: ModerationReport, input: { action: 'action' | 'dismiss'; now: Date }): void {
  if (report.status !== 'pending') {
    throw new InvalidModerationError('این گزارش قبلا بررسی شده است.');
  }
  report.status = input.action === 'action' ? 'actioned' : 'dismissed';
  report.reviewedAt = input.now;
}
