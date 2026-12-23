/**
 * منابع داده گزارش‌های compliance (تاکسونومی + موجودی).
 *
 * در production (`db` موجود) باید هر دو از Postgres بخوانند؛ قبلاً هر دو به
 * مخزن حافظه‌ای وصل بودند و گزارش‌ها در استقرار واقعی همیشه خالی/صفر بودند
 * (BE-CMP-03). مخزن حافظه‌ای فقط برای تست و حالت بدون دیتابیس می‌ماند.
 */
import type { JipDb } from '@jip/database';
import { keifiTransactionsForReport } from './keifi-pos-report.adapter.js';
import { KyselyReportInventoryRepository } from './report-inventory.kysely.js';
import { InMemoryReportInventoryRepository } from './in-memory.repositories.js';
import { InMemoryPosTransactionRepository } from '../../keifi/infrastructure/in-memory.repositories.js';
import { KyselyPosTransactionRepository } from '../../keifi/infrastructure/kysely.repositories.js';
import type { ReportInventoryRepository, ReportTransactionRepository } from '../application/reports.js';

export interface ComplianceReportSources {
  transactionRepository: ReportTransactionRepository;
  inventoryRepository: ReportInventoryRepository;
}

export function complianceReportSources(db: JipDb | undefined): ComplianceReportSources {
  if (db !== undefined) {
    return {
      transactionRepository: keifiTransactionsForReport(new KyselyPosTransactionRepository(db)),
      inventoryRepository: new KyselyReportInventoryRepository(db),
    };
  }
  return {
    transactionRepository: keifiTransactionsForReport(new InMemoryPosTransactionRepository()),
    inventoryRepository: new InMemoryReportInventoryRepository(),
  };
}
