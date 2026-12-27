import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, ConfirmDialogComponent,
  EmptyStateComponent, FormRowComponent, InputComponent, LoadingStateComponent, PageHeaderComponent,
  SelectComponent, TableCellDirective, TableComponent, ToastService,
} from '@jip/design-system-angular';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { SalesOrder, SalesOrderLine } from '../../core/wholesaler-api.service';
import {
  dateLabel as faDateLabel, digits as faDigits, formatQty as faFormatQty, lineTotal, money as faMoney,
  sumLinesLabel,
} from '../format-helpers';
import {
  ORDER_ALLOWED_NEXT, SALES_ORDER_STATUS_LABEL, nextOptionsFor, salesOrderStatusVariant,
} from '../status-labels';
import type { StatusVariant } from '../status-labels';

interface PendingTransition {
  title: string;
  message: string;
  id: string;
  to: string;
  reason: string;
}
type SalesRow = {
  id: string; code: string; buyer: string; amountLabel: string;
  statusLabel: string; statusVariant: StatusVariant; referencePoCode: string; dateLabel: string;
};
type SalesLineRow = { sku: string; quantityLabel: string; unitLabel: string; totalLabel: string };

/** صفحه سفارش‌های فروش بنکدار: فهرست، جزئیات و تغییر وضعیت سفارش. */
@Component({
  selector: 'app-sales-orders',
  standalone: true,
  imports: [
    AlertComponent, BadgeComponent, ButtonComponent, CardComponent, ConfirmDialogComponent,
    EmptyStateComponent, FormRowComponent, InputComponent, LoadingStateComponent, PageHeaderComponent,
    SelectComponent, TableCellDirective, TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header
        [level]="1"
        title="سفارش‌های فروش"
        subtitle="نمای فروشنده از سفارش‌های دوطرفه به‌همراه ارجاع تجاری به سفارش خرید."
      >
        <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست سفارش‌ها</h2>
          <span class="muted">{{ digits(rows().length) }} سفارش</span>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری سفارش‌ها…"></jip-loading-state>
        } @else if (rows().length === 0) {
          <jip-empty-state
            title="سفارش فروشی ثبت نشده است."
            description="سفارش‌های فروش از پیش‌فاکتورهای پذیرفته‌شده ایجاد می‌شوند."
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="سفارش فروشی ثبت نشده است.">
            <ng-template jipCell="code" let-o><span class="mono">{{ o.code }}</span></ng-template>
            <ng-template jipCell="status" let-o>
              <jip-badge [variant]="o.statusVariant" [label]="o.statusLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="referencePoCode" let-o><span class="mono muted">{{ o.referencePoCode }}</span></ng-template>
            <ng-template jipCell="actions" let-o>
              <div class="actions">
                <jip-button variant="secondary" size="sm" (clicked)="openTransition(o.id)">تغییر وضعیت</jip-button>
                <jip-button variant="ghost" size="sm" (clicked)="select(o.id)">
                  {{ detail()?.id === o.id ? 'بستن' : 'جزئیات' }}
                </jip-button>
              </div>
            </ng-template>
          </jip-table>
        }
      </jip-card>

      @if (target(); as order) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">تغییر وضعیت سفارش <span class="mono">{{ orderCode(order) }}</span></h2>
            <jip-button variant="ghost" size="sm" (clicked)="closeTransition()">بستن</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>کد</dt><dd class="mono">{{ orderCode(order) }}</dd></div>
            <div class="row"><dt>خریدار</dt><dd>{{ buyerLabel(order) }}</dd></div>
            <div class="row"><dt>وضعیت</dt><dd><jip-badge [variant]="statusVariant(order.status)" [label]="statusLabel(order.status)"></jip-badge></dd></div>
            <div class="row"><dt>مبلغ</dt><dd>{{ amountLabel(order) }}</dd></div>
            <div class="row"><dt>سفارش خرید مرجع</dt><dd class="mono muted">{{ referenceLabel(order) }}</dd></div>
            <div class="row"><dt>تاریخ</dt><dd>{{ dateLabel(order.createdAt) }}</dd></div>
          </dl>
          @if (hasLines(order)) {
            <div class="section-head"><h3 class="section-title">اقلام سفارش</h3></div>
            <jip-table [columns]="lineColumns" [rows]="lineRows(order)" emptyMessage="قلمی ثبت نشده است.">
              <ng-template jipCell="sku" let-l><span class="mono">{{ l.sku }}</span></ng-template>
            </jip-table>
          }
          <div class="section-head"><h3 class="section-title">وضعیت بعدی</h3></div>
          @if (transitionOptions().length > 0) {
            <jip-form-row>
              <jip-select label="وضعیت بعدی" name="soNextStatus" [options]="transitionOptions()" [value]="nextStatus()" (valueChange)="setNextStatus($event)"></jip-select>
              <jip-button variant="secondary" (clicked)="askTransition(nextStatus())">اعمال وضعیت</jip-button>
            </jip-form-row>
            @if (needsReason()) {
              <jip-form-row>
                <jip-input label="دلیل رد/لغو" name="soReason" placeholder="دلیل را وارد کنید" [value]="transitionReason()" (valueChange)="transitionReason.set($event)"></jip-input>
              </jip-form-row>
            }
          } @else {
            <p class="muted">برای این وضعیت انتقال بعدی تعریف نشده است.</p>
          }
        </jip-card>
      }

      @if (detail(); as order) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات سفارش <span class="mono">{{ orderCode(order) }}</span></h2>
            <jip-button variant="ghost" size="sm" (clicked)="closeDetail()">بستن</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>کد</dt><dd class="mono">{{ orderCode(order) }}</dd></div>
            <div class="row"><dt>خریدار</dt><dd>{{ buyerLabel(order) }}</dd></div>
            <div class="row"><dt>وضعیت</dt><dd><jip-badge [variant]="statusVariant(order.status)" [label]="statusLabel(order.status)"></jip-badge></dd></div>
            <div class="row"><dt>مبلغ</dt><dd>{{ amountLabel(order) }}</dd></div>
            <div class="row"><dt>سفارش خرید مرجع</dt><dd class="mono muted">{{ referenceLabel(order) }}</dd></div>
            <div class="row"><dt>تاریخ</dt><dd>{{ dateLabel(order.createdAt) }}</dd></div>
          </dl>
          <div class="section-head"><h3 class="section-title">اقلام سفارش</h3></div>
          <jip-table [columns]="lineColumns" [rows]="lineRows(order)" emptyMessage="قلمی ثبت نشده است.">
            <ng-template jipCell="sku" let-l><span class="mono">{{ l.sku }}</span></ng-template>
          </jip-table>
        </jip-card>
      }

      <jip-confirm-dialog
        [open]="pendingOp() !== null"
        [title]="pendingOp()?.title ?? ''"
        [message]="pendingOp()?.message ?? ''"
        confirmText="تأیید"
        cancelText="انصراف"
        [danger]="true"
        [loading]="confirmBusy()"
        (confirm)="doPending()"
        (cancel)="pendingOp.set(null)"
      ></jip-confirm-dialog>
    </section>
  `,
  host: { dir: 'rtl' },
})
export class SalesOrdersComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'buyer', label: 'خریدار' },
    { key: 'amountLabel', label: 'مبلغ' },
    { key: 'status', label: 'وضعیت' },
    { key: 'referencePoCode', label: 'سفارش خرید مرجع' },
    { key: 'dateLabel', label: 'تاریخ' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly lineColumns: TableColumn[] = [
    { key: 'sku', label: 'کالا' },
    { key: 'quantityLabel', label: 'تعداد' },
    { key: 'unitLabel', label: 'قیمت واحد' },
    { key: 'totalLabel', label: 'جمع' },
  ];

  readonly digits = faDigits;
  readonly formatQty = faFormatQty;
  readonly money = faMoney;
  readonly dateLabel = faDateLabel;

  readonly items = signal<SalesOrder[]>([]);
  readonly detail = signal<SalesOrder | null>(null);
  readonly target = signal<SalesOrder | null>(null);
  readonly loading = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly nextStatus = signal('');
  readonly transitionReason = signal('');
  readonly pendingOp = signal<PendingTransition | null>(null);

  readonly rows = computed<SalesRow[]>(() =>
    this.items().map((o) => ({
      id: o.id,
      code: this.orderCode(o),
      buyer: this.buyerLabel(o),
      amountLabel: this.amountLabel(o),
      statusLabel: this.statusLabel(o.status),
      statusVariant: salesOrderStatusVariant(o.status),
      referencePoCode: this.referenceLabel(o),
      dateLabel: this.dateLabel(o.createdAt),
    })),
  );

  readonly transitionOptions = computed(() => {
    const t = this.target();
    return t === null ? [] : this.allowedNext(t.status);
  });

  readonly needsReason = computed(
    () => this.nextStatus() === 'rejected' || this.nextStatus() === 'cancelled',
  );

  ngOnInit(): void {
    void this.refresh();
  }

  private allowedNext(status: string): Array<{ value: string; label: string }> {
    return nextOptionsFor(status, ORDER_ALLOWED_NEXT, SALES_ORDER_STATUS_LABEL).filter(
      (o) => o.value !== 'submitted',
    );
  }

  statusLabel(status: string): string {
    return SALES_ORDER_STATUS_LABEL[status] ?? status;
  }

  statusVariant(status: string): StatusVariant {
    return salesOrderStatusVariant(status);
  }

  orderCode(o: SalesOrder): string {
    return typeof o.code === 'string' && o.code.length > 0 ? o.code : '#' + o.id.slice(0, 8);
  }

  buyerLabel(o: SalesOrder): string {
    return typeof o.buyerOrganizationId === 'string' && o.buyerOrganizationId.length > 0
      ? o.buyerOrganizationId
      : '—';
  }

  referenceLabel(o: SalesOrder): string {
    return typeof o.sourcePurchaseOrderId === 'string' && o.sourcePurchaseOrderId.length > 0
      ? o.sourcePurchaseOrderId
      : '—';
  }

  amountLabel(o: SalesOrder): string {
    if (typeof o.totalRial === 'string' && o.totalRial.length > 0) return this.money(o.totalRial);
    return sumLinesLabel(o.lines ?? []);
  }

  hasLines(o: SalesOrder): boolean {
    return (o.lines ?? []).length > 0;
  }

  lineRows(o: SalesOrder): SalesLineRow[] {
    const lines: SalesOrderLine[] = o.lines ?? [];
    return lines.map((l) => {
      const total = lineTotal(l);
      return {
        sku: l.skuId,
        quantityLabel: this.formatQty(l.quantity),
        unitLabel: this.money(l.unitPriceRial),
        totalLabel: Number.isFinite(total) ? this.money(total) : '—',
      };
    });
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listSalesOrders());
    } catch {
      this.error.set('خطا در دریافت سفارش‌های فروش. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  openTransition(id: string): void {
    const order = this.items().find((o) => o.id === id);
    if (order === undefined) return;
    this.detail.set(null);
    this.target.set(order);
    this.initNextStatus(order.status);
  }

  closeTransition(): void {
    this.target.set(null);
    this.nextStatus.set('');
    this.transitionReason.set('');
  }

  closeDetail(): void {
    this.detail.set(null);
  }

  async select(id: string): Promise<void> {
    if (this.detail()?.id === id) {
      this.closeDetail();
      return;
    }
    this.target.set(null);
    this.error.set(null);
    try {
      const order = await this.api.getSalesOrder(id);
      this.detail.set(order);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای جزئیات');
    }
  }

  private initNextStatus(status: string): void {
    const opts = this.allowedNext(status);
    this.nextStatus.set(opts.length > 0 ? opts[0].value : '');
    this.transitionReason.set('');
  }

  setNextStatus(value: string): void {
    this.nextStatus.set(value);
    if (value !== 'rejected' && value !== 'cancelled') this.transitionReason.set('');
  }

  askTransition(to: string): void {
    const t = this.target();
    if (t === null || to.trim().length === 0) return;
    if (to === 'rejected' || to === 'cancelled') {
      const reason = this.transitionReason().trim();
      if (reason.length === 0) {
        this.error.set('دلیل رد یا لغو الزامی است.');
        return;
      }
      this.error.set(null);
      const label = SALES_ORDER_STATUS_LABEL[to] ?? to;
      this.pendingOp.set({
        title: 'تغییر وضعیت سفارش',
        message: 'وضعیت سفارش به «' + label + '» تغییر کند؟ این عمل قطعی است.',
        id: t.id,
        to,
        reason,
      });
      return;
    }
    void this.doTransition(t.id, to, null);
  }

  async doPending(): Promise<void> {
    const op = this.pendingOp();
    if (op === null || this.confirmBusy()) return;
    this.confirmBusy.set(true);
    try {
      await this.doTransition(op.id, op.to, op.reason);
      this.pendingOp.set(null);
      this.transitionReason.set('');
    } finally {
      this.confirmBusy.set(false);
    }
  }

  private async doTransition(id: string, to: string, reason: string | null): Promise<void> {
    this.error.set(null);
    try {
      const updated = await this.api.transitionSalesOrder(id, to, reason);
      this.toast.success('وضعیت سفارش تغییر کرد.');
      if (this.target()?.id === id) this.target.set(updated);
      if (this.detail()?.id === id) this.detail.set(updated);
      this.initNextStatus(updated.status);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تغییر وضعیت';
      this.error.set(message);
      this.toast.error(message);
    }
  }
}