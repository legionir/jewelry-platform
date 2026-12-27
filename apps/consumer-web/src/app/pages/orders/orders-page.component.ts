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
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  SelectComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatDateJalali, formatRial, toPersianDigits } from '@jip/formatting';
import { ConsumerOrdersApiService } from '../../core/consumer-orders-api.service';
import type { ConsumerOrder } from '../../core/consumer-orders-api.service';

type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

const STATUS_META: Record<ConsumerOrder['status'], { label: string; variant: StatusVariant }> = {
  pending_payment: { label: 'در انتظار پرداخت', variant: 'warning' },
  paid: { label: 'پرداخت‌شده', variant: 'success' },
  fulfilled: { label: 'تحویل‌شده', variant: 'success' },
  cancelled: { label: 'لغوشده', variant: 'danger' },
};

type OrderRow = {
  id: string;
  number: string;
  status: ConsumerOrder['status'];
  itemCountLabel: string;
  totalLabel: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  createdAtLabel: string;
};

@Component({
  selector: 'app-orders-page',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SelectComponent,
    TableCellDirective,
    TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header [level]="1" title="سفارش‌ها" subtitle="وضعیت سفارش‌ها و پرداخت‌های شما">
        <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }

      @if (loading()) {
        <jip-loading-state label="در حال بارگذاری سفارش‌ها…"></jip-loading-state>
      } @else if (orders().length === 0) {
        <jip-empty-state
          title="سفارشی ثبت نشده است."
          description="پس از اولین خرید، سفارش‌های شما اینجا نمایش داده می‌شود."
          actionLabel="مشاهدهٔ کاتالوگ"
          (action)="goCatalog()"
        ></jip-empty-state>
      } @else {
        <jip-card padding="lg">
          <jip-form-row>
            <jip-input
              label="جست‌وجوی شماره سفارش"
              name="orderQuery"
              placeholder="ORD-1042"
              [value]="query()"
              (valueChange)="query.set($event)"
            ></jip-input>
            <jip-select
              label="وضعیت"
              name="orderStatus"
              [options]="statusOptions"
              [value]="statusFilter()"
              (valueChange)="statusFilter.set($event)"
            ></jip-select>
            <jip-button variant="secondary" type="submit" (clicked)="applyFilter()">اعمال فیلتر</jip-button>
          </jip-form-row>
        </jip-card>

        <jip-card padding="none">
          <jip-table [columns]="columns" [rows]="filteredRows()" emptyMessage="سفارشی با این فیلتر یافت نشد.">
            <ng-template jipCell="number" let-o><span class="mono">{{ o.number }}</span></ng-template>
            <ng-template jipCell="itemCount" let-o>{{ o.itemCountLabel }}</ng-template>
            <ng-template jipCell="total" let-o>{{ o.totalLabel }}</ng-template>
            <ng-template jipCell="status" let-o><jip-badge [variant]="o.statusVariant" [label]="o.statusLabel"></jip-badge></ng-template>
            <ng-template jipCell="createdAt" let-o>{{ o.createdAtLabel }}</ng-template>
            <ng-template jipCell="actions" let-o>
              <div class="op-actions">
                <jip-button variant="secondary" size="sm" (clicked)="toggleDetails(o.id)">
                  {{ selectedId() === o.id ? 'بستن' : 'مشاهده' }}
                </jip-button>
                @if (o.status === 'pending_payment') {
                  <jip-button variant="primary" size="sm" [disabled]="true">پرداخت</jip-button>
                }
              </div>
            </ng-template>
          </jip-table>
        </jip-card>

        @if (selectedOrder(); as order) {
          <jip-card padding="lg">
            <div class="section-head">
              <h3 class="section-title">اقلام سفارش {{ order.number }}</h3>
              <jip-button variant="ghost" size="sm" (clicked)="selectedId.set(null)">بستن جزئیات</jip-button>
            </div>
            <ul class="items">
              @for (item of order.items; track $index) {
                <li>
                  <span>{{ item.name }} × {{ digits(item.quantity) }}</span>
                  <strong>{{ money(item.lineTotalRial) }}</strong>
                </li>
              }
            </ul>
            <div class="total">
              <span>جمع کل</span>
              <strong>{{ money(order.totalRial) }}</strong>
            </div>
            @if (order.status === 'pending_payment') {
              <div class="payment-box">
                <p class="muted">پرداخت آنلاین در این نسخه غیرفعال است؛ تا اتصال و اعتبارسنجی درگاه معتبر، کد پیگیری به‌تنهایی پرداخت را تأیید نمی‌کند.</p>
                <jip-button variant="secondary" [disabled]="true">پرداخت پس از اتصال درگاه فعال می‌شود</jip-button>
              </div>
            }
          </jip-card>
        }
      }
    </section>
  `,
})
export class OrdersPageComponent implements OnInit {
  private readonly api = inject(ConsumerOrdersApiService);
  private readonly router = inject(Router);

  readonly orders = signal<ConsumerOrder[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly query = signal('');
  readonly statusFilter = signal('all');
  readonly appliedQuery = signal('');
  readonly appliedStatus = signal('all');
  readonly selectedId = signal<string | null>(null);

  readonly statusOptions = [
    { value: 'all', label: 'همه' },
    { value: 'pending_payment', label: 'در انتظار پرداخت' },
    { value: 'paid', label: 'پرداخت‌شده' },
    { value: 'fulfilled', label: 'تحویل‌شده' },
    { value: 'cancelled', label: 'لغوشده' },
  ];

  readonly columns: TableColumn[] = [
    { key: 'number', label: 'شماره سفارش' },
    { key: 'itemCount', label: 'تعداد اقلام' },
    { key: 'total', label: 'مبلغ کل' },
    { key: 'status', label: 'وضعیت' },
    { key: 'createdAt', label: 'تاریخ ثبت' },
    { key: 'actions', label: 'عملیات' },
  ];

  readonly filteredRows = computed<OrderRow[]>(() => {
    const term = this.appliedQuery().trim().toLowerCase();
    const status = this.appliedStatus();
    return this.orders()
      .filter((o) => (status === 'all' ? true : o.status === status))
      .filter((o) => (term.length === 0 ? true : o.number.toLowerCase().includes(term)))
      .map((o) => this.toRow(o));
  });

  readonly selectedOrder = computed(() => {
    const id = this.selectedId();
    if (id === null) return null;
    return this.orders().find((o) => o.id === id) ?? null;
  });

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.orders.set(await this.api.list());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطا در دریافت سفارش‌ها. دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  applyFilter(): void {
    this.appliedQuery.set(this.query());
    this.appliedStatus.set(this.statusFilter());
    this.selectedId.set(null);
  }

  toggleDetails(id: string): void {
    this.selectedId.update((current) => (current === id ? null : id));
  }

  goCatalog(): void {
    void this.router.navigate(['/catalog']);
  }

  digits(value: number): string {
    return toPersianDigits(String(value));
  }

  money(amount: string): string {
    return formatRial(amount);
  }

  private toRow(order: ConsumerOrder): OrderRow {
    const meta = STATUS_META[order.status];
    return {
      id: order.id,
      number: order.number,
      status: order.status,
      itemCountLabel: this.digits(order.items.length) + ' قلم',
      totalLabel: formatRial(order.totalRial),
      statusLabel: meta.label,
      statusVariant: meta.variant,
      createdAtLabel: formatDateJalali(order.createdAt),
    };
  }
}
