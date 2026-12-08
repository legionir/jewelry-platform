/**
 * Platform-admin — ردپای حسابرسی اقدام‌های مدیریتی.
 */
export interface AdminAuditEntry {
  readonly id: string;
  readonly at: Date;
  readonly actorOrg: string;
  readonly action: string;
  readonly target: string | null;
  readonly detail: string | null;
}

export function createAdminAuditEntry(input: {
  id: string; actorOrg: string; action: string;
  target?: string | null; detail?: string | null; now: Date;
}): AdminAuditEntry {
  return {
    id: input.id, at: input.now, actorOrg: input.actorOrg,
    action: input.action, target: input.target ?? null,
    detail: input.detail ?? null,
  };
}
