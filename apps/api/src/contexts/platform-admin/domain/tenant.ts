/**
 * Platform-admin — رکورد سطح پلتفرم هر مستاجر (سازمان).
 * مدیریت وضعیت اشتراک/تعلیق در سطح پلتفرم، جدا از پروفایل داخلی سازمان.
 */
import { InvalidTenantError, TenantStateError } from './errors.js';

export type TenantStatus = 'active' | 'suspended';

export interface TenantRecord {
  readonly organizationId: string;
  name: string;
  planCode: string;
  status: TenantStatus;
  suspendReason: string | null;
  readonly createdAt: Date;
  updatedAt: Date;
}

export function upsertTenant(input: {
  organizationId: string; name: string; planCode?: string | null; now: Date;
}): TenantRecord {
  if (input.organizationId.trim().length === 0) {
    throw new InvalidTenantError('شناسه سازمان الزامی است.');
  }
  const name = input.name.trim();
  if (name.length < 2 || name.length > 200) {
    throw new InvalidTenantError('نام مستاجر باید بین ۲ تا ۲۰۰ نویسه باشد.');
  }
  return {
    organizationId: input.organizationId, name,
    planCode: input.planCode === undefined || input.planCode === null ? 'default' : input.planCode,
    status: 'active', suspendReason: null,
    createdAt: input.now, updatedAt: input.now,
  };
}

export function suspendTenant(record: TenantRecord, input: { reason: string; now: Date }): void {
  if (record.status === 'suspended') {
    throw new TenantStateError('مستاجر قبلا تعلیق شده است.');
  }
  if (input.reason.trim().length < 5 || input.reason.length > 500) {
    throw new InvalidTenantError('دلیل تعلیق باید بین ۵ تا ۵۰۰ نویسه باشد.');
  }
  record.status = 'suspended';
  record.suspendReason = input.reason.trim();
  record.updatedAt = input.now;
}

export function reactivateTenant(record: TenantRecord, now: Date): void {
  if (record.status === 'active') {
    throw new TenantStateError('مستاجر در حال حاضر فعال است.');
  }
  record.status = 'active';
  record.suspendReason = null;
  record.updatedAt = now;
}
