/**
 * Compliance context — آداپتور خواندن تراکنش‌های POS (مخزن keifi) برای گزارش‌ها.
 *
 * مخزن keifi فهرست‌ها را صفحه‌بندی‌شده برمی‌گرداند؛ گزارش‌ها کل ردیف‌های سازمان
 * را لازم دارند، پس این آداپتور صفحه‌ها را تا رسیدن به `total` پیمایش می‌کند.
 */

import type { PosTransactionRepository } from '../../keifi/application/ports.js';
import type {
  ReportPosTransaction,
  ReportTransactionRepository,
} from '../application/reports.js';

const PAGE_SIZE = 200;

/** تبدیل مخزن تراکنش keifi به پورت خواندنی گزارش. */
export function keifiTransactionsForReport(
  repository: Pick<PosTransactionRepository, 'listByOrganization'>,
): ReportTransactionRepository {
  return {
    async listByOrganization(organizationId: string): Promise<ReportPosTransaction[]> {
      const all: ReportPosTransaction[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const page = await repository.listByOrganization(organizationId, {
          limit: PAGE_SIZE,
          offset,
        });
        all.push(...page.items);
        if (all.length >= page.total || page.items.length === 0) break;
      }
      return all;
    },
  };
}
