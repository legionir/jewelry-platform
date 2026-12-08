/**
 * Production — use case «ثبت سابقهٔ QC» (پذیرش/رد).
 *
 * قاعده: پیش از ثبت QC باید دستور کار تکمیل (بسته) شده باشد و همهٔ Job Ticketهای
 * آن دستور کار بسته شده باشند. سابقهٔ QC به‌صورت append-only ثبت می‌شود و فقط
 * یک QC پذیرش‌شده می‌تواند رسید کالای نهایی ایجاد کند.
 */

import { createProductionQcRecord, type ProductionQcRecord, type QcDisposition } from '../domain/qc.js';
import { WorkOrderNotFoundError, WorkOrderNotCompletedError, JobTicketsNotClosedError } from '../domain/errors.js';
import type { Clock, IdGenerator, JobTicketRepository, QcRepository, WorkOrderRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case ثبت سابقهٔ QC. */
export interface RecordQcDeps extends RecordProductionAuditDeps {
  workOrderRepository: WorkOrderRepository;
  jobTicketRepository: JobTicketRepository;
  qcRepository: QcRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ثبت سابقهٔ QC. */
export interface RecordQcInput {
  organizationId: string;
  workOrderId: string;
  quantity: string;
  disposition: QcDisposition;
  notes?: string | null;
  inspectedBy: string;
  actorId: string;
}

/** ثبت سابقهٔ QC و بازگرداندن آن. */
export async function recordQcUseCase(deps: RecordQcDeps, input: RecordQcInput): Promise<ProductionQcRecord> {
  const workOrder = await deps.workOrderRepository.findById(input.organizationId, input.workOrderId);
  if (workOrder === null) {
    throw new WorkOrderNotFoundError(input.workOrderId);
  }
  if (workOrder.status !== 'completed') {
    throw new WorkOrderNotCompletedError(input.workOrderId, workOrder.status);
  }

  const jobTickets = await deps.jobTicketRepository.listByOrganization(input.organizationId, {
    workOrderId: input.workOrderId,
  });
  const openCount = jobTickets.items.filter((jt) => jt.status !== 'closed').length;
  if (openCount > 0) {
    throw new JobTicketsNotClosedError(String(openCount));
  }

  const record = createProductionQcRecord({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    workOrderId: input.workOrderId,
    quantity: input.quantity,
    disposition: input.disposition,
    notes: input.notes ?? null,
    inspectedBy: input.inspectedBy,
    inspectedAt: deps.clock.now(),
  });

  await deps.qcRepository.create(record);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action: input.disposition === 'accepted' ? 'work_order.qc_accepted' : 'work_order.qc_rejected',
    entityType: 'work_order',
    entityId: input.workOrderId,
    actorId: input.actorId,
    details: { qcRecordId: record.id, quantity: record.quantity, inspectedBy: input.inspectedBy },
  });
  return record;
}
