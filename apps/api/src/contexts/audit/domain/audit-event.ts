/**
 * Audit context — entity رویداد حسابرسی (audit event).
 *
 * یک رویداد حسابرسی ثبت می‌کند که چه کسی (actor_user_id)، در کدام سازمان
 * (organization_id)، چه اقدامی (action) روی چه موجودیتی (entity_type/entity_id)
 * انجام داد و payload مربوطه را در قالب jsonb نگه می‌دارد.
 * توابع این فایل side-effect ندارند؛ ذخیره‌سازی با repository انجام می‌شود.
 */

/** مجموعه اقدامات شناخته‌شده‌ی حسابرسی. */
export const AuditEventAction = {
  Create: 'create',
  Update: 'update',
  Delete: 'delete',
  Read: 'read',
  OrganizationCreated: 'organization:created',
  OrganizationUpdated: 'organization:updated',
  MemberInvited: 'member:invited',
  MemberAccepted: 'member:accepted',
  MemberRemoved: 'member:removed',
  OutboxPublished: 'outbox:published',
  OutboxSent: 'outbox:sent',
  OutboxFailed: 'outbox:failed',
  InboxConsumed: 'inbox:consumed',
} as const;

export type AuditEventAction = (typeof AuditEventAction)[keyof typeof AuditEventAction];

/** entity رویداد حسابرسی. */
export interface AuditEvent {
  readonly id: string;
  readonly organizationId: string | null;
  readonly actorUserId: string | null;
  readonly action: AuditEventAction;
  readonly entityType: string;
  readonly entityId: string | null;
  readonly payload: unknown;
  readonly createdAt: Date;
}

/** داده لازم برای ساخت رویداد حسابرسی جدید. */
export interface CreateAuditEventInput {
  id: string;
  organizationId?: string | null;
  actorUserId?: string | null;
  action: AuditEventAction;
  entityType: string;
  entityId?: string | null;
  payload: unknown;
  createdAt?: Date;
}

/** ساخت رویداد حسابرسی جدید (بدون side-effect). */
export function createAuditEvent(input: CreateAuditEventInput): AuditEvent {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    organizationId: input.organizationId ?? null,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    payload: input.payload,
    createdAt: now,
  };
}
