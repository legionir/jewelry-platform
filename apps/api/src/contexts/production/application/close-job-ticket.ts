/**
 * Production — use case «بستن Job Ticket».
 *
 * قاعده: اختلاف مواد (outstanding) بدون دلیل ثبت‌شده قابل بستن نیست (در دامنه
 * اعمال می‌شود).
 */

import { closeJobTicket, type JobTicket } from '../domain/job-ticket.js';
import { JobTicketNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, JobTicketRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case بستن Job Ticket. */
export interface CloseJobTicketDeps extends RecordProductionAuditDeps {
  jobTicketRepository: JobTicketRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case بستن Job Ticket. */
export interface CloseJobTicketInput {
  organizationId: string;
  jobTicketId: string;
  reason?: string | null;
  actorId: string;
}

/** بستن Job Ticket و ثبت audit. */
export async function closeJobTicketUseCase(
  deps: CloseJobTicketDeps,
  input: CloseJobTicketInput,
): Promise<JobTicket> {
  const jobTicket = await deps.jobTicketRepository.findById(input.organizationId, input.jobTicketId);
  if (jobTicket === null) {
    throw new JobTicketNotFoundError(input.jobTicketId);
  }
  const updated = closeJobTicket(jobTicket, input.reason ?? null, deps.clock.now());
  await deps.jobTicketRepository.save(updated);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'job_ticket.closed',
    entityType: 'job_ticket',
    entityId: updated.id,
    actorId: input.actorId,
    details: { code: updated.code, reason: input.reason ?? '' },
  });
  return updated;
}
