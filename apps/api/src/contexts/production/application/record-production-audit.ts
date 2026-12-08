/**
 * Production context — ثبت رویداد audit تولید.
 *
 * هر عملیات حساس (انتشار، تغییر وضعیت، انصراف، بستن، نسخهٔ جدید BOM/routing)
 * یک ورودی append-only در دفتر audit تولید ثبت می‌کند. زنجیرهٔ hash از آخرین
 * ورودی سازمان ادامه می‌یابد تا دست‌کاری تاریخی قابل تشخیص باشد.
 */

import {
  createProductionAuditEntry,
  latestProductionAuditEntry,
  type ProductionAuditAction,
  type ProductionAuditDetails,
  type ProductionAuditEntry,
} from '../domain/audit.js';
import type { Clock, IdGenerator, ProductionAuditRepository } from './ports.js';

/** وابستگی‌های ثبت audit تولید. */
export interface RecordProductionAuditDeps {
  productionAuditRepository: ProductionAuditRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی ثبت audit تولید. */
export interface RecordProductionAuditInput {
  organizationId: string;
  action: ProductionAuditAction;
  entityType: string;
  entityId: string;
  actorId: string;
  details?: ProductionAuditDetails;
}

/** ثبت یک ورودی audit تولید و بازگرداندن آن. */
export async function recordProductionAudit(
  deps: RecordProductionAuditDeps,
  input: RecordProductionAuditInput,
): Promise<ProductionAuditEntry> {
  const existing = await deps.productionAuditRepository.listByOrganization(input.organizationId);
  const previous = latestProductionAuditEntry(existing);
  const entry = createProductionAuditEntry(
    {
      id: deps.idGenerator.generate(),
      organizationId: input.organizationId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      actorId: input.actorId,
      occurredAt: deps.clock.now(),
      details: input.details ?? {},
    },
    previous,
  );
  return deps.productionAuditRepository.append(entry);
}
