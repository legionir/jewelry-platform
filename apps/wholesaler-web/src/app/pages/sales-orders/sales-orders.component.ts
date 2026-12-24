import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { SalesOrder } from '../../core/wholesaler-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, ToastService, TableComponent, TableCellDirective, SelectComponent } from '@jip/design-system-angular';

/**
 * صفحه سفارش‌های فروش (آینه سفارش خرید طرف مقابل).
 * هر طرف دفتر و سند مستقل خود را دارد؛ وضعیت مشترک بدون افشای
 * حساب‌های داخلی طرفین همگام می‌شود. ارجاع تجاری (sourcePurchaseOrderId)
 * پیوند دو طرف را نشان می‌دهد.
 */
@Component({
  selector: 'app-sales-orders',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, SelectComponent],
  template: `
  <section class="page">
    <jip-page-header title="سفارش‌های فروش (آینه)" subtitle="نمای فروشنده از سفارش‌های دوطرفه به‌همراه ارجاع تجاری به سفارش خرید."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <div class="form-row">
        <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      </div>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="سفارش فروشی ثبت نشده است."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="code" let-o><span class="mono">{{ o.code ?? shortId(o.id) }}</span></ng-template>
          <ng-template jipCell="buyer" let-o><span class="mono">{{ shortIdOrDash(o.buyerOrganizationId) }}</span></ng-template>
          <ng-template jipCell="status" let-o>{{ orderStatusFa(o.status) }}</ng-template>
          <ng-template jipCell="source" let-o><span class="mono">{{ shortIdOrDash(o.sourcePurchaseOrderId) }}</span></ng-template>
          <ng-template jipCell="actions" let-o>
            <div class="actions">
              <jip-button variant="secondary" (clicked)="select(o.id)">جزئیات</jip-button>
            </div>
          </ng-template>
        </jip-table>
      }
    </jip-card>
    @if (detail() !== null) {
      <jip-card>
        <h3>تغییر وضعیت مشترک</h3>
        <p class="muted">سفارش: <span class="mono">{{ detailCode() }}</span> — وضعیت فعلی: {{ detailStatusFa() }}</p>
        <div class="form-row">
          <jip-select label="وضعیت جدید" name="nextStatus" [options]="transitionOptions" [value]="nextStatus()" (valueChange)="nextStatus.set($event)"></jip-select>
          <jip-button variant="primary" (clicked)="askTransition(nextStatus())">اعمال وضعیت</jip-button>
        </div>
      </jip-card>
    }
    <jip-confirm-dialog
      [open]="pendingStatus() !== null"
      title="تغییر وضعیت سفارش"
      [message]="pendingStatus() === 'rejected' ? 'وضعیت سفارش به «ردشده» تغییر کند؟ این عمل قطعی است.' : 'وضعیت سفارش به «لغوشده» تغییر کند؟ این عمل قطعی است.'"
      confirmText="تأیید"
      cancelText="انصراف"
      [danger]="true"
      [loading]="confirmBusy()"
      (confirm)="doPending()"
      (cancel)="pendingStatus.set(null)"
    ></jip-confirm-dialog>
  </section>
  `,
  host: { dir: 'rtl' },
})
export class SalesOrdersComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [{ key: 'code', label: 'شناسه' }, { key: 'buyer', label: 'خریدار' }, { key: 'status', label: 'وضعیت' }, { key: 'source', label: 'ارجاع خرید' }, { key: 'actions', label: 'اقدام' }];

  readonly items = signal<SalesOrder[]>([]);
  readonly detail = signal<SalesOrder | null>(null);
  readonly loading = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingStatus = signal<string | null>(null);
  readonly nextStatus = signal('accepted');
  readonly transitionOptions = [
    { value: 'accepted', label: 'پذیرش' },
    { value: 'in_progress', label: 'در جریان' },
    { value: 'fulfilled', label: 'تحقق‌یافته' },
    { value: 'closed', label: 'بسته' },
    { value: 'rejected', label: 'رد' },
    { value: 'cancelled', label: 'لغو' },
  ];

  shortId(id: string): string {
    return '#' + id.slice(0, 8);
  }

  shortIdOrDash(id: string | null | undefined): string {
    return id === null || id === undefined ? '—' : this.shortId(id);
  }

  orderStatusFa(status: string): string {
    const label: Record<string, string> = { draft: 'پیش‌نویس', submitted: 'ثبت‌شده', accepted: 'پذیرفته‌شده', in_progress: 'در جریان', fulfilled: 'تحقق‌یافته', closed: 'بسته‌شده', rejected: 'ردشده', cancelled: 'لغوشده' };
    return label[status] ?? status;
  }

  detailCode(): string {
    const d = this.detail();
    if (d === null) { return '—'; }
    return d.code ?? this.shortId(d.id);
  }

  detailStatusFa(): string {
    const d = this.detail();
    if (d === null) { return '—'; }
    return this.orderStatusFa(d.status);
  }

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listSalesOrders());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async select(id: string): Promise<void> {
    this.error.set(null);
    try {
      this.detail.set(await this.api.getSalesOrder(id));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای جزئیات');
    }
  }

  askTransition(to: string): void {
    if (this.detail() === null) {
      return;
    }
    if (to === 'rejected' || to === 'cancelled') {
      this.error.set(null);
      this.pendingStatus.set(to);
      return;
    }
    void this.doTransition(to);
  }

  async doPending(): Promise<void> {
    const to = this.pendingStatus();
    if (to === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    try {
      await this.doTransition(to);
      this.pendingStatus.set(null);
    } finally {
      this.confirmBusy.set(false);
    }
  }

  private async doTransition(to: string): Promise<void> {
    const d = this.detail();
    if (d === null) {
      return;
    }
    this.error.set(null);
    try {
      this.detail.set(await this.api.transitionSalesOrder(d.id, to));
      this.toast.success('وضعیت سفارش تغییر کرد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تغییر وضعیت';
      this.error.set(message);
      this.toast.error(message);
    }
  }
}
