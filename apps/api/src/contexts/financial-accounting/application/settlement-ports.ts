/**
 * Financial Accounting context — پورت خواندن تسویه‌نامه‌های ثبت‌شده.
 *
 * نوشتن تسویه فقط از مسیر اتمیک `atomicPosting` انجام می‌شود؛ این پورت
 * صرفاً برای خواندن/فهرست‌کردن ردیف‌های ثبت‌شده در routeها است.
 */

import type { Settlement } from '../domain/settlement.js';

/** پورت دسترسی خواندنی به تسویه‌نامه‌ها. */
export interface SettlementRepository {
  listByOrganization(organizationId: string): Promise<Settlement[]>;
  findById(organizationId: string, id: string): Promise<Settlement | null>;
}
