/**
 * Production — use case «ثبت رویداد مصرف/ضایعات مواد» (material transaction).
 *
 * یک رویداد append-only در دفتر مصرف/ضایعات ثبت می‌کند و به خط مواد یک Job
 * Ticket ارجاع می‌دهد. قاعده: مجموع (مصرف + ضایعات + برگشت) خط نباید از مقدار
 * تحویل‌شده تجاوز کند. idempotencyKey با داده یکسان همان رویداد قبلی را
 * برمی‌گرداند و با داده متفاوت با خطای conflict رد می‌شود.
 */

import {
  createMaterialTransaction,
  sameTransactionPayload,
  assertWithinIssueAllowance,
  type MaterialTransaction,
  type MaterialTransactionType,
} from '../domain/material-transaction.js';
import { findMaterialLine } from '../domain/job-ticket.js';
import { JobTicketNotFoundError, IdempotencyConflictError } from '../domain/errors.js';
import { formatDecimal, parseDecimal } from '../domain/decimal.js';
import type { Clock, IdGenerator, JobTicketRepository, MaterialTransactionRepository } from './ports.js';
import { recordProductionAudit, type RecordProductionAuditDeps } from './record-production-audit.js';

/** وابستگی‌های use case ثبت رویداد مصرف/ضایعات مواد. */
export interface RecordMaterialTransactionDeps extends RecordProductionAuditDeps {
  jobTicketRepository: JobTicketRepository;
  materialTransactionRepository: MaterialTransactionRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی use case ثبت رویداد مصرف/ضایعات مواد. */
export interface RecordMaterialTransactionInput {
  organizationId: string;
  jobTicketId: string;
  lineId: string;
  type: MaterialTransactionType;
  quantity: string;
  idempotencyKey: string;
  actorId: string;
}

/** ثبت رویداد مصرف/ضایعات مواد و بازگرداندن آن. */
export async function recordMaterialTransactionUseCase(
  deps: RecordMaterialTransactionDeps,
  input: RecordMaterialTransactionInput,
): Promise<MaterialTransaction> {
  const existing = await deps.materialTransactionRepository.findByIdempotencyKey(
    input.organizationId,
    input.idempotencyKey,
  );

  const jobTicket = await deps.jobTicketRepository.findById(input.organizationId, input.jobTicketId);
  if (jobTicket === null) {
    throw new JobTicketNotFoundError(input.jobTicketId);
  }
  const line = findMaterialLine(jobTicket, input.lineId);

  // idempotency: کلید یکسان + داده یکسان = همان رویداد قبلی؛ داده متفاوت = conflict.
  if (existing !== null) {
    const same = sameTransactionPayload(existing, {
      type: input.type,
      lineId: input.lineId,
      materialId: line.materialId,
      quantity: input.quantity,
    });
    if (same) {
      return existing;
    }
    throw new IdempotencyConflictError(input.idempotencyKey);
  }

  // محاسبه مجموع مصرف/ضایعات قبلی این خط و بررسی تجاوز از issued.
  const transactions = await deps.materialTransactionRepository.listByJobTicket(
    input.organizationId,
    input.jobTicketId,
  );
  let spent = 0n;
  for (const transaction of transactions) {
    if (transaction.lineId === input.lineId) {
      spent += parseDecimal(transaction.quantity, 'quantity');
    }
  }
  assertWithinIssueAllowance({
    lineId: input.lineId,
    issuedQuantity: line.issuedQuantity,
    returnedQuantity: line.returnedQuantity,
    spentQuantity: formatDecimal(spent),
    requestedQuantity: input.quantity,
  });

  const transaction = createMaterialTransaction({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    jobTicketId: input.jobTicketId,
    lineId: input.lineId,
    materialId: line.materialId,
    type: input.type,
    quantity: input.quantity,
    actorId: input.actorId,
    occurredAt: deps.clock.now(),
    idempotencyKey: input.idempotencyKey,
  });

  await deps.materialTransactionRepository.append(transaction);
  await recordProductionAudit(deps, {
    organizationId: input.organizationId,
    action:
      input.type === 'consumption' ? 'job_ticket.material_consumed' : 'job_ticket.material_scrapped',
    entityType: 'job_ticket',
    entityId: input.jobTicketId,
    actorId: input.actorId,
    details: {
      lineId: input.lineId,
      materialId: line.materialId,
      quantity: transaction.quantity,
    },
  });

  return transaction;
}
