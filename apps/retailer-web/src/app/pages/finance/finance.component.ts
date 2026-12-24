import { Component, computed, inject, signal } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, PageHeaderComponent, SpinnerComponent, TableComponent } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PosTransaction } from '../../core/retailer-api.service';

/**
 * صفحه مالی خرده‌فروش: نمای فروش، مرجوعی و خالص صندوق
 * از تراکنش‌های واقعی POS.
 */
@Component({
  selector: 'app-finance',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, PageHeaderComponent, SpinnerComponent, TableComponent],
  template: `
  <section class="page">
    <jip-page-header title="مالی و گزارش صندوق" subtitle="جمع‌بندی فروش، مرجوعی/تبدیل و خالص صندوق از تراکنش‌های واقعی."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else {
        <jip-table [columns]="columns" [rows]="summary()"></jip-table>
      }
    </jip-card>
  </section>
  `,
  host: { dir: 'rtl' },
})
export class FinanceComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  readonly columns: TableColumn[] = [
    { key: 'label', label: 'شاخص' },
    { key: 'value', label: 'مقدار' },
  ];
  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  ngOnInit(): void { void this.refresh(); }
  private sumOf(type: string): number {
    let total = 0;
    const list = this.items();
    for (const t of list) {
      if (t.type === type) {
        const n = Number(t.totalAmount);
        if (Number.isFinite(n)) { total += n; }
      }
    }
    return total;
  }
  readonly summary = computed(() => [
    { label: 'جمع فروش (ریال)', value: this.totalSales() },
    { label: 'جمع مرجوعی / تبدیل (ریال)', value: this.totalRefunds() },
    { label: 'خالص صندوق (ریال)', value: this.net() },
    { label: 'تعداد تراکنش‌ها', value: this.items().length },
  ]);

  totalSales(): number {
    const total = this.sumOf('sale');
    return total;
  }
  totalRefunds(): number {
    return this.sumOf('return') + this.sumOf('conversion');
  }
  net(): number {
    return this.totalSales() - this.totalRefunds();
  }
  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try { this.items.set(await this.api.listPosTransactions()); }
    catch (err) { this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری'); }
    finally { this.loading.set(false); }
  }
}
