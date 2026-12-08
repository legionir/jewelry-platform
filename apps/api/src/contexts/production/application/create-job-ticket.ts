/**
 * Production — use case «ساخت Job Ticket» برای دستور کار و استادکار.
 */

import { createJobTicket, type JobTicket } from '../domain/job-ticket.js';
import { WorkOrderNotFoundError, KarigarNotFoundError, DuplicateJobTicketCodeError } from '../domain/errors.js';
import type { Clock, IdGenerator, JobTicketRepository, KarigarRepository, WorkOrderRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case ساخت Job Ticket. */
export interface CreateJobTicketDeps extends RecordProductionAuditDeps {
  workOrderRepository: WorkOrderRepository;
  karigarRepository: KarigarRepository;
  jobTicketRepository: JobTicketRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ساخت Job Ticket. */
export interface CreateJobTicketInput {
  organizationId: string;
  code: string;
  workOrderId: string;
  karigarId: string;
  actorId: string;
}

/** ساخت Job Ticket و ثبت audit. */
export async function createJobTicketUseCase(
  deps: CreateJobTicketDeps,
  input: CreateJobTicketInput,
): Promise<JobTicket> {
  const workOrder = await deps.workOrderRepository.findById(input.organizationId, input.workOrderId);
  if (workOrder === null) {
    throw new WorkOrderNotFoundError(input.workOrderId);
  }
  const karigar = await deps.karigarRepository.findById(input.organizationId, input.karigarId);
  if (karigar === null) {
    throw new KarigarNotFoundError(input.karigarId);
  }
  const existing = await deps.jobTicketRepository.findByCode(input.organizationId, input.code);
  if (existing !== null) {
    throw new DuplicateJobTicketCodeError(input.code);
  }

  const jobTicket = createJobTicket({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    workOrderId: workOrder.id,
    productionOrderId: workOrder.productionOrderId,
    karigarId: karigar.id,
    createdAt: deps.clock.now(),
  });

  await deps.jobTicketRepository.create(jobTicket);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: 'job_ticket.created',
    entityType: 'job_ticket',
    entityId: jobTicket.id,
    actorId: input.actorId,
    details: { code: jobTicket.code, workOrderId: workOrder.id },
  });
  return jobTicket;
}
