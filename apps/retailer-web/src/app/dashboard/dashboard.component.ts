import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  PageHeaderComponent,
  SkeletonComponent,
  StatCardComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatRial, toPersianDigits } from '@jip/formatting';
import { RetailerApiService } from '../core/retailer-api.service';
import type { PosTransaction } from '../core/retailer-api.service';
import { POS_TYPE_LABEL, posTypeVariant } from '../pages/status-labels';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    SkeletonComponent,
    StatCardComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './dashboard.component.html',
  host: { dir: 'rtl' },
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly skeletons = [1, 2, 3, 4];

  readonly transactions = signal<PosTransaction[]>([]);
  readonly repairs = signal(0);
  readonly purchases = signal(0);
  readonly catalog = signal(0);

  readonly recentColumns: TableColumn[] = [
    { key: 'number', label: 'شماره' },
    { key: 'amountLabel', label: 'مبلغ' },
    { key: 'status', label: 'وضعیت' },
  ];

  readonly recentSales = computed(() =>
    this.transactions()
      .slice(0, 3)
      .map((t) => ({
        id: t.id,
        number: '#' + t.id.slice(0, 8),
        amountLabel: this.money(t.totalAmount),
        typeLabel: POS_TYPE_LABEL[t.type] ?? t.type,
        statusVariant: posTypeVariant(t.type),
      })),
  );

  readonly totalSales = computed(() =>
    this.transactions()
      .filter((t) => t.type === 'sale')
      .reduce((sum, t) => sum + this.toNumber(t.totalAmount), 0),
  );
  readonly invoiceCount = computed(
    () => this.transactions().filter((t) => t.type === 'sale').length,
  );
  readonly returnCount = computed(
    () => this.transactions().filter((t) => t.type === 'return' || t.type === 'conversion').length,
  );

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [pos, repairs, purchases, catalog] = await Promise.all([
        this.api.listPosTransactions(),
        this.api.listRepairOrders(),
        this.api.listPurchaseOrders(),
        this.api.searchCatalog(''),
      ]);
      this.transactions.set(pos);
      this.repairs.set(repairs.length);
      this.purchases.set(purchases.length);
      this.catalog.set(catalog.length);
    } catch {
      this.error.set('خطا در بارگذاری داشبورد؛ اتصال را بررسی کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  private toNumber(raw: string | undefined): number {
    const n = Number(raw ?? 0);
    return Number.isFinite(n) ? n : 0;
  }

  money(raw: string | undefined): string {
    if (raw === undefined || raw.length === 0) return '—';
    try {
      return formatRial(this.toNumber(raw));
    } catch {
      return raw;
    }
  }

  digits(value: number): string {
    return toPersianDigits(String(value));
  }

  go(path: string): void {
    void this.router.navigate([path]);
  }
}
