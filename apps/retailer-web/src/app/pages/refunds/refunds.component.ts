import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PosTransaction } from '../../core/retailer-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { ConfirmDialogComponent, ToastService, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent } from '@jip/design-system-angular';

/**
 * صفحه مرجوعی/تبدیل خرده‌فروش: ثبت مرجوعی متصل به سند اصلی.
 * مرجوعی به سند اصلی متصل و اثر آن قابل ردیابی است.
 */
@Component({
  selector: 'app-refunds',
  standalone: true,
  imports: [ConfirmDialogComponent, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent],
  template: `
  <section class="page">
    <jip-page-header title="مرجوعی / تبدیل" subtitle="ثبت مرجوعی یا تبدیل کالا؛ هر سند به تراکنش اصلی متصل می‌ماند."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>ثبت مرجوعی / تبدیل</h3>
      <div class="form-row">
        <jip-select label="نوع" name="rtype" [options]="typeOptions" [value]="type()" (valueChange)="type.set($event)"></jip-select>
        <jip-input label="مبلغ (ریال)" name="ramount" placeholder="2000000" inputmode="decimal" [value]="amount()" (valueChange)="amount.set($event)"></jip-input>
        <jip-input label="نرخ لحظه‌ای" name="rrate" placeholder="1.5" inputmode="decimal" [value]="rate()" (valueChange)="rate.set($event)"></jip-input>
        <jip-button variant="primary" [disabled]="creating()" (clicked)="askSubmit(type(), amount(), rate())">
          {{ creating() ? 'در حال ثبت…' : 'ثبت' }}
        </jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>اسناد مرجوعی / تبدیل</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="سندی ثبت نشده است."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="id" let-t><span class="mono">{{ t.id }}</span></ng-template>
          <ng-template jipCell="type" let-t>{{ t.type === 'return' ? 'مرجوعی' : 'تبدیل' }}</ng-template>
          <ng-template jipCell="amount" let-t>{{ t.totalAmount ?? '—' }}</ng-template>
        </jip-table>
      }
    </jip-card>
    <jip-confirm-dialog
      [open]="pendingSubmit() !== null"
      [title]="pendingSubmit()?.type === 'return' ? 'ثبت مرجوعی' : 'ثبت تبدیل'"
      [message]="pendingSubmit()?.type === 'return' ? 'مرجوعی به مبلغ ' + (pendingSubmit()?.totalAmount ?? '') + ' ریال ثبت شود؟' : 'تبدیل به مبلغ ' + (pendingSubmit()?.totalAmount ?? '') + ' ریال ثبت شود؟'"
      confirmText="ثبت"
      cancelText="انصراف"
      [danger]="true"
      [loading]="confirmBusy()"
      (confirm)="doSubmit()"
      (cancel)="pendingSubmit.set(null)"
    ></jip-confirm-dialog>
  </section>
  `,
  host: { dir: 'rtl' },
})
export class RefundsComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);
  readonly columns: TableColumn[] = [
    { key: 'id', label: 'شناسه' },
    { key: 'type', label: 'نوع' },
    { key: 'amount', label: 'مبلغ (ریال)' },
  ];
  readonly typeOptions = [
    { value: 'return', label: 'مرجوعی' },
    { value: 'conversion', label: 'تبدیل' },
  ];
  readonly type = signal('return');
  readonly amount = signal('');
  readonly rate = signal('');
  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingSubmit = signal<{ type: string; totalAmount: string; rateSnapshot: string } | null>(null);
  ngOnInit(): void { void this.refresh(); }
  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const all = await this.api.listPosTransactions();
      this.items.set(
        all.filter(function (t) { return t.type === 'return' || t.type === 'conversion'; }),
      );
    } catch (err) { this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری'); }
    finally { this.loading.set(false); }
  }
  askSubmit(type: string, totalAmount: string, rateSnapshot: string): void {
    if (totalAmount.trim().length === 0 || rateSnapshot.trim().length === 0) {
      this.error.set('مبلغ و نرخ الزامی‌اند.');
      return;
    }
    this.error.set(null);
    this.pendingSubmit.set({ type, totalAmount: totalAmount.trim(), rateSnapshot: rateSnapshot.trim() });
  }

  async doSubmit(): Promise<void> {
    const pending = this.pendingSubmit();
    if (pending === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createPosTransaction({ type: pending.type, total_amount: pending.totalAmount, rate_snapshot: pending.rateSnapshot });
      this.toast.success(pending.type === 'return' ? 'مرجوعی با موفقیت ثبت شد.' : 'تبدیل با موفقیت ثبت شد.');
      this.pendingSubmit.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirmBusy.set(false);
      this.creating.set(false);
    }
  }
}
