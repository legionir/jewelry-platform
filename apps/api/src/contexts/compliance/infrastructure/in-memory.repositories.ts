/**
 * Compliance context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند.
 */

import type { RulebookVersion } from '../domain/rulebook.js';
import type { Invoice } from '../domain/invoice.js';
import type {
  RulebookRepository,
  InvoiceRepository,
  Clock,
  IdGenerator,
} from '../application/ports.js';
import type {
  ReportInventoryRepository,
} from '../application/reports.js';

/** repository in-memory نسخه‌های rulebook. */
export class InMemoryRulebookRepository implements RulebookRepository {
  private readonly versions = new Map<string, RulebookVersion>();

  async create(version: RulebookVersion): Promise<RulebookVersion> {
    this.versions.set(version.id, version);
    return version;
  }

  async update(version: RulebookVersion): Promise<RulebookVersion> {
    this.versions.set(version.id, version);
    return version;
  }

  async findById(id: string): Promise<RulebookVersion | null> {
    return this.versions.get(id) ?? null;
  }

  async listByOrganization(organizationId: string): Promise<RulebookVersion[]> {
    return [...this.versions.values()]
      .filter((v) => v.organizationId === organizationId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.versions.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.versions.clear();
    for (const item of items as RulebookVersion[]) {
      this.versions.set(item.id, item);
    }
  }
}

/** repository in-memory صورتحساب‌ها. */
export class InMemoryInvoiceRepository implements InvoiceRepository {
  private readonly invoices = new Map<string, Invoice>();

  async create(invoice: Invoice): Promise<Invoice> {
    this.invoices.set(invoice.id, invoice);
    return invoice;
  }

  async update(invoice: Invoice): Promise<Invoice> {
    this.invoices.set(invoice.id, invoice);
    return invoice;
  }

  async findById(id: string): Promise<Invoice | null> {
    return this.invoices.get(id) ?? null;
  }

  async findByNumber(
    organizationId: string,
    invoiceNumber: string,
  ): Promise<Invoice | null> {
    for (const invoice of this.invoices.values()) {
      if (
        invoice.organizationId === organizationId &&
        invoice.invoiceNumber === invoiceNumber
      ) {
        return invoice;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string): Promise<Invoice[]> {
    return [...this.invoices.values()].filter(
      (invoice) => invoice.organizationId === organizationId,
    );
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.invoices.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.invoices.clear();
    for (const item of items as Invoice[]) {
      this.invoices.set(item.id, item);
    }
  }
}

/** ساعت قابل کنترل برای تست‌ها. */
export class FixedClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return new Date(this.current.getTime());
  }

  /** جابه‌جایی زمان جاری به لحظهٔ مشخص. */
  set(date: Date): void {
    this.current = date;
  }

  /** افزودن تعداد روز به زمان جاری. */
  advanceDays(days: number): void {
    this.current = new Date(this.current.getTime() + days * 86_400_000);
  }
}

/** تولید شناسهٔ ترتیبی قابل پیش‌بینی برای تست‌ها. */
export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  constructor(private readonly prefix = 'id') {}

  generate(): string {
    this.counter += 1;
    return `${this.prefix}-${this.counter.toString().padStart(4, '0')}`;
  }
}

/** ردیف موجودی برای گزارش. */
export interface InventoryRow {
  readonly skuId: string;
  readonly weightG: string;
  readonly rateSnapshot: string;
  readonly value: string;
}

/** repository in-memory موجودی برای گزارش موجودی. */
export class InMemoryReportInventoryRepository
  implements ReportInventoryRepository
{
  private readonly rows = new Map<string, InventoryRow & { organizationId: string }>();

  async listByOrganization(
    organizationId: string,
  ): Promise<(Omit<InventoryRow, 'organizationId'>)[]> {
    return [...this.rows.values()]
      .filter((row) => row.organizationId === organizationId)
      .map((row) => ({
        skuId: row.skuId,
        weightG: row.weightG,
        rateSnapshot: row.rateSnapshot,
        value: row.value,
      }));
  }

  /** افزودن ردیف موجودی (برای تست و seed). */
  add(organizationId: string, row: Omit<InventoryRow, 'organizationId'>): void {
    this.rows.set(row.skuId, { ...row, organizationId });
  }

  /** فقط عملیات DR: برون‌دهی کامل داده برای snapshot. */
  snapshotData(): unknown[] {
    return [...this.rows.values()];
  }

  /** فقط عملیات DR: بازگرداندن داده از snapshot. */
  restoreData(items: unknown[]): void {
    this.rows.clear();
    for (const item of items as (InventoryRow & { organizationId: string })[]) {
      this.rows.set(item.skuId, item);
    }
  }
}
