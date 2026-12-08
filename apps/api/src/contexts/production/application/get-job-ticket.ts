/**
 * Production — use case «دریافت یک Job Ticket».
 */

import type { JobTicket } from '../domain/job-ticket.js';
import { JobTicketNotFoundError } from '../domain/errors.js';
import type { JobTicketRepository } from './ports.js';

/** وابستگی‌های use case دریافت Job Ticket. */
export interface GetJobTicketDeps {
  jobTicketRepository: JobTicketRepository;
}

/** ورودی use case دریافت Job Ticket. */
export interface GetJobTicketInput {
  organizationId: string;
  jobTicketId: string;
}

/** دریافت Job Ticket یا خطای not found. */
export async function getJobTicket(
  deps: GetJobTicketDeps,
  input: GetJobTicketInput,
): Promise<JobTicket> {
  const jobTicket = await deps.jobTicketRepository.findById(input.organizationId, input.jobTicketId);
  if (jobTicket === null) {
    throw new JobTicketNotFoundError(input.jobTicketId);
  }
  return jobTicket;
}
