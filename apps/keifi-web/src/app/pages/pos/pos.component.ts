import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { KeifiApiService } from '../../core/keifi-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, ToastService, TableComponent, TableCellDirective, InputComponent, SelectComponent } from '@jip/design-system-angular';
import type { PosTransaction } from '../../core/keifi-api.service';

const POS_TYPE_LABEL: Record<string, string> = {
  sale: 'فروش',
  return: 'مرجوعی',
  conversion: 'تبدیل',
};

/**
 * صفحه صندوق کیفی: فروش، مرجوعی و تبدیل. هر تراکنش، دفتر مالی و
 * وزنی را با reference صحیح به‌روزرسانی می‌کند و به سند مبنا متصل است.
 */
@Component({
  selector: 'app-pos',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent],
  template: `
  <section class="page">
    <jip-page-header title="صندوق کیفی (POS)" subtitle="ثبت فروش، مرجوعی و تبدیل با مبلغ کل و نرخ لحظه‌ای."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>تراکنش جدید</h3>
      <div class="form-row">
        <jip-select label="نوع" name="ptype" [options]="typeOptions" [value]="type()" (valueChange)="type.set($event)"></jip-select>
        <jip-input label="مبلغ کل (ریال)" name="pamount" placeholder="5000000" inputmode="decimal" [value]="amount()" (valueChange)="amount.set($event)"></jip-input>
        <jip-input label="نرخ لحظه‌ای" name="prate" placeholder="1.5" inputmode="decimal" [value]="rate()" (valueChange)="rate.set($event)"></jip-input>
        <jip-button variant="primary" [disabled]="creating()" (clicked)="create(type(), amount(), rate())">
          {{ creating() ? 'در حال ثبت…' : 'ثبت تراکنش' }}
        </jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>فهرست تراکنش‌ها</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="تراکنشی ثبت نشده است."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="id" let-t><span class="mono">{{ shortId(t.id) }}</span></ng-template>
          <ng-template jipCell="type" let-t>{{ posTypeFa(t.type) }}</ng-template>
          <ng-template jipCell="amount" let-t>{{ t.totalAmount ?? '—' }}</ng-template>
        </jip-table>
      }
    </jip-card>
  </section>
  `,
  host: { dir: 'rtl' },
})
export class PosComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'id', label: 'شناسه' },
    { key: 'type', label: 'نوع' },
    { key: 'amount', label: 'مبلغ (ریال)' },
  ];
  readonly typeOptions = [
    { value: 'sale', label: 'فروش' },
    { value: 'return', label: 'مرجوعی' },
    { value: 'conversion', label: 'تبدیل' },
  ];
  readonly type = signal('sale');
  readonly amount = signal('');
  readonly rate = signal('');
  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);

  shortId(id: string): string {
    return '#' + id.slice(0, 8);
  }

  posTypeFa(type: string): string {
    return POS_TYPE_LABEL[type] ?? type;
  }

  ngOnInit(): void {
    void this.refresh();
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

  async create(type: string, totalAmount: string, rateSnapshot: string): Promise<void> {
    if (totalAmount.trim().length === 0 || rateSnapshot.trim().length === 0) {
      this.error.set('مبلغ کل و نرخ لحظه‌ای الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createPosTransaction({
        type,
        total_amount: totalAmount.trim(),
        rate_snapshot: rateSnapshot.trim(),
      });
      this.toast.success('تراکنش با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }
}
