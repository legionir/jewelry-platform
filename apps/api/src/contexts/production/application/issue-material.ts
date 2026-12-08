/**
 * Production — use case «تحویل مواد به استادکار» (material issue).
 */

import { issueMaterial, type JobTicket } from '../domain/job-ticket.js';
import { JobTicketNotFoundError } from '../domain/errors.js';
import type { Clock, IdGenerator, JobTicketRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case تحویل مواد. */
export interface IssueMaterialDeps extends RecordProductionAuditDeps {
  jobTicketRepository: JobTicketRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case تحویل مواد. */
export interface IssueMaterialInput {
  organizationId: string;
  jobTicketId: string;
  materialId: string;
  description?: string | null;
  quantity: string;
  actorId: string;
}

/** تحویل مواد به استادکار و ثبت audit. */
export async function issueMaterialUseCase(
  deps: IssueMaterialDeps,
  input: IssueMaterialInput,
): Promise<JobTicket> {
  const jobTicket = await deps.jobTicketRepository.findById(input.organizationId, input.jobTicketId);
  if (jobTicket === null) {
    throw new JobTicketNotFoundError(input.jobTicketId);
  }
  const lineId = deps.idGenerator.generate();
  const updated = issueMaterial(jobTicket, {
    lineId,
    materialId: input.materialId,
    description: input.description ?? null,
    quantity: input.quantity,
    issuedAt: deps.clock.now(),
  });
  await deps.jobTicketRepository.save(updated);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'job_ticket.material_issued',
    entityType: 'job_ticket',
    entityId: updated.id,
    actorId: input.actorId,
    details: { lineId, materialId: input.materialId, quantity: input.quantity },
  });
  return updated;
}
