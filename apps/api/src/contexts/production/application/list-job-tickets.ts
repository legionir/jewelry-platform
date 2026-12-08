/**
 * Production — use case «فهرست Job Ticketها».
 */

import type { JobTicket, JobTicketStatus } from '../domain/job-ticket.js';
import type { JobTicketRepository } from './ports.js';

/** وابستگی‌های use case فهرست Job Ticketها. */
export interface ListJobTicketsDeps {
  jobTicketRepository: JobTicketRepository;
}

/** ورودی use case فهرست Job Ticketها. */
export interface ListJobTicketsInput {
  organizationId: string;
  status?: JobTicketStatus;
  workOrderId?: string;
  karigarId?: string;
  limit?: number;
  offset?: number;
}

/** فهرست Job Ticketهای سازمان جاری با فیلتر اختیاری. */
export async function listJobTickets(
  deps: ListJobTicketsDeps,
  input: ListJobTicketsInput,
): Promise<{ items: JobTicket[]; total: number }> {
  return deps.jobTicketRepository.listByOrganization(input.organizationId, {
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.workOrderId === undefined ? {} : { workOrderId: input.workOrderId }),
    ...(input.karigarId === undefined ? {} : { karigarId: input.karigarId }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
    ...(input.offset === undefined ? {} : { offset: input.offset }),
  });
}
