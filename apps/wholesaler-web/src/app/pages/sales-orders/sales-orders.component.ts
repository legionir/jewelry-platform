import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { SalesOrder } from '../../core/wholesaler-api.service';
import { ConfirmDialogComponent, ToastService } from '@jip/design-system-angular';

/**
 * صفحه سفارش‌های فروش (آینه سفارش خرید طرف مقابل).
 * هر طرف دفتر و سند مستقل خود را دارد؛ وضعیت مشترک بدون افشای
 * حساب‌های داخلی طرفین همگام می‌شود. ارجاع تجاری (sourcePurchaseOrderId)
 * پیوند دو طرف را نشان می‌دهد.
 */
@Component({
  selector: 'app-sales-orders',
  standalone: true,
  imports: [ConfirmDialogComponent],
  template: `
  <section class="page">
    <h2>سفارش‌های فروش (آینه)</h2>
    <p class="page-desc">نمای فروشنده از سفارش‌های دوطرفه به‌همراه ارجاع تجاری به سفارش خرید.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <div class="form-row">
        <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      </div>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">سفارش فروشی ثبت نشده است.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>شناسه</th><th>خریدار</th><th>وضعیت</th><th>ارجاع خرید</th><th>اقدام</th></tr></thead>
          <tbody>
            @for (o of items(); track o.id) {
              <tr>
                <td class="mono">{{ o.code ?? shortId(o.id) }}</td>
                <td class="mono">{{ shortIdOrDash(o.buyerOrganizationId) }}</td>
                <td>{{ orderStatusFa(o.status) }}</td>
                <td class="mono">{{ shortIdOrDash(o.sourcePurchaseOrderId) }}</td>
                <td class="actions">
                  <button type="button" class="btn-outline" (click)="select(o.id)">جزئیات</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
    @if (detail() !== null) {
      <div class="card">
        <h3>تغییر وضعیت مشترک</h3>
        <p class="muted">سفارش: <span class="mono">{{ detailCode() }}</span> — وضعیت فعلی: {{ detailStatusFa() }}</p>
        <div class="form-row">
          <label>وضعیت جدید
            <select #st>
              <option value="accepted">پذیرش</option>
              <option value="in_progress">در جریان</option>
              <option value="fulfilled">تحقق‌یافته</option>
              <option value="closed">بسته</option>
              <option value="rejected">رد</option>
              <option value="cancelled">لغو</option>
            </select>
          </label>
          <button type="button" class="btn-primary" (click)="askTransition(st.value)">اعمال وضعیت</button>
        </div>
      </div>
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
  styles: `
.page { display: grid; gap: 0.75rem; padding: 0.5rem 0; }
.page-desc { margin: 0; color: #555; }
.card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; }
.form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; }
label { display: grid; gap: 0.2rem; font-size: 0.85rem; }
select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }
.btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; }
.btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; }
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; }
.actions { display: flex; gap: 0.4rem; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
  `,
  host: { dir: 'rtl' },
})
export class SalesOrdersComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly items = signal<SalesOrder[]>([]);
  readonly detail = signal<SalesOrder | null>(null);
  readonly loading = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingStatus = signal<string | null>(null);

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
