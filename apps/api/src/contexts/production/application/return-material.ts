/**
 * Production — use case «برگشت مواد از استادکار» (material return).
 *
 * قاعده: برگشت نمی‌تواند بیش از مقدار تحویل‌شده باشد (در دامنه اعمال می‌شود).
 */

import { returnMaterial, type JobTicket } from '../domain/job-ticket.js';
import { JobTicketNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, JobTicketRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case برگشت مواد. */
export interface ReturnMaterialDeps extends RecordProductionAuditDeps {
  jobTicketRepository: JobTicketRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case برگشت مواد. */
export interface ReturnMaterialInput {
  organizationId: string;
  jobTicketId: string;
  lineId: string;
  quantity: string;
  actorId: string;
}

/** برگشت مواد از استادکار و ثبت audit. */
export async function returnMaterialUseCase(
  deps: ReturnMaterialDeps,
  input: ReturnMaterialInput,
): Promise<JobTicket> {
  const jobTicket = await deps.jobTicketRepository.findById(input.organizationId, input.jobTicketId);
  if (jobTicket === null) {
    throw new JobTicketNotFoundError(input.jobTicketId);
  }
  const updated = returnMaterial(jobTicket, {
    lineId: input.lineId,
    quantity: input.quantity,
    returnedAt: deps.clock.now(),
  });
  await deps.jobTicketRepository.save(updated);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'job_ticket.material_returned',
    entityType: 'job_ticket',
    entityId: updated.id,
    actorId: input.actorId,
    details: { lineId: input.lineId, quantity: input.quantity },
  });
  return updated;
}
