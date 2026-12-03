/**
 * Audit context — use case «ثبت رویداد حسابرسی».
 *
 * فقط نوشتن است (بدون تغییر/حذف). رویداد پس از ثبت، قابل تغییر نیست.
 */

import { createAuditEvent, AuditEventAction } from '../domain/audit-event.js';
import { AuditWriteError } from '../domain/errors.js';
import type {
  AuditRepository,
  Clock,
  IdGenerator,
} from './ports.js';

/** وابستگی‌های use case ثبت رویداد حسابرسی. */
export interface RecordAuditDeps {
  auditRepository: AuditRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case. */
export interface RecordAuditInput {
  organizationId?: string | null;
  actorUserId?: string | null;
  action: AuditEventAction;
  entityType: string;
  entityId?: string | null;
  payload: unknown;
}

/** خروجی use case. */
export interface RecordAuditOutput {
  eventId: string;
  createdAt: Date;
}

/** اجرای use case ثبت رویداد حسابرسی. */
export async function recordAudit(
  deps: RecordAuditDeps,
  input: RecordAuditInput,
): Promise<RecordAuditOutput> {
  const now = deps.clock.now();
  const event = createAuditEvent({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId ?? null,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    payload: input.payload,
    createdAt: now,
  });

  try {
    await deps.auditRepository.create(event);
  } catch (cause) {
    throw new AuditWriteError(
      `ثبت رویداد حسابرسی با خطا مواجه شد: ${cause instanceof Error ? cause.message : String(cause)}`,
    );
  }

  return {
    eventId: event.id,
    createdAt: event.createdAt,
  };
}
