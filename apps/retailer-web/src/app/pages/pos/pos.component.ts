import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { formatMoneyPair } from '@jip/formatting';
import type { TableColumn } from '@jip/design-system-angular';
import { ToastService, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent } from '@jip/design-system-angular';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PosTransaction } from '../../core/retailer-api.service';

/**
 * صفحه صندوق فروش (POS) اپ خرده‌فروش.
 * ثبت فروش حضوری طلا و جواهر با مبلغ کل و نرخ لحظه‌ای.
 */
@Component({
  selector: 'app-pos',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent],
  template: `
  <section class="page">
    <jip-page-header title="صندوق فروش (POS)" subtitle="ثبت فروش حضوری طلا و جواهر: مبلغ کل و نرخ لحظه‌ای، صدور تراکنش."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>فروش جدید</h3>
      <div class="form-row">
        <jip-input label="مبلغ کل (ریال)" name="pamount" placeholder="5000000" inputmode="decimal" [value]="totalAmount()" (valueChange)="totalAmount.set($event)"></jip-input>
        <jip-input label="نرخ لحظه‌ای" name="prate" placeholder="1.5" inputmode="decimal" [value]="rateSnapshot()" (valueChange)="rateSnapshot.set($event)"></jip-input>
        <jip-button variant="primary" [disabled]="creating()" (clicked)="sell(totalAmount(), rateSnapshot())">
          {{ creating() ? 'در حال ثبت…' : 'ثبت فروش' }}
        </jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>فروش‌های ثبت‌شده</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (sales().length === 0) {
        <jip-empty-state title="فروشی ثبت نشده است."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="sales()">
          <ng-template jipCell="id" let-t><span class="mono">{{ shortId(t.id) }}</span></ng-template>
          <ng-template jipCell="amount" let-t>{{ formatAmount(t.totalAmount) }}</ng-template>
          <ng-template jipCell="rate" let-t>{{ t.rateSnapshot ?? '—' }}</ng-template>
        </jip-table>
      }
    </jip-card>
  </section>
  `,
  host: { dir: 'rtl' },
})
export class PosComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'id', label: 'شناسه' },
    { key: 'amount', label: 'مبلغ (تومان / ریال)' },
    { key: 'rate', label: 'نرخ' },
  ];
  readonly totalAmount = signal('');
  readonly rateSnapshot = signal('');
  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  sales(): PosTransaction[] {
    return this.items().filter(function (t) {
      return t.type === 'sale';
    });
  }

  formatAmount(totalRial: string): string {
    const pair = formatMoneyPair(totalRial);
    return pair.toman + ' / ' + pair.rial;
  }

  shortId(id: string): string {
    return '#' + id.slice(0, 8);
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listPosTransactions());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async sell(totalAmount: string, rateSnapshot: string): Promise<void> {
    if (totalAmount.trim().length === 0 || rateSnapshot.trim().length === 0) {
      this.error.set('مبلغ کل و نرخ لحظه‌ای الزامی‌اند.');
      this.toast.error('مبلغ کل و نرخ لحظه‌ای الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createPosTransaction({
        type: 'sale',
        total_amount: totalAmount.trim(),
        rate_snapshot: rateSnapshot.trim(),
      });
      await this.refresh();
      this.toast.success('فروش با موفقیت ثبت شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت فروش';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }
}
