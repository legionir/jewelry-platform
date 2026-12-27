import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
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
  TableCellDirective,
  TableComponent,
  ToastService,
} from '@jip/design-system-angular';
import { formatDateJalali, formatRial, toPersianDigits } from '@jip/formatting';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PurchaseOrder } from '../../core/retailer-api.service';
import { PURCHASE_STATUS_LABEL, purchaseStatusVariant } from '../status-labels';
import type { StatusVariant } from '../status-labels';

type PurchaseRow = {
  id: string;
  code: string;
  supplier: string;
  amountLabel: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  dateLabel: string;
};

type PurchaseLineRow = {
  skuId: string;
  quantityLabel: string;
  unitPriceLabel: string;
  totalLabel: string;
};

/**
 * صفحه خرید کالا خرده‌فروش: ثبت سفارش خرید از تأمین‌کننده
 * و پیگیری وضعیت سفارش‌ها.
 */
@Component({
  selector: 'app-purchases',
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
    TableCellDirective,
    TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header
        [level]="1"
        title="خریدها"
        subtitle="ثبت خرید از بنکداران و پیگیری دریافت"
      >
        <jip-button variant="primary" (clicked)="scrollToForm()">خرید جدید</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }

      <jip-card padding="lg" id="purchase-form">
        <div class="section-head">
          <h2 class="section-title">ثبت سفارش خرید</h2>
        </div>
        <jip-form-row>
          <jip-input label="کد" name="pcode" placeholder="PO-R-001" [value]="code()" (valueChange)="code.set($event)"></jip-input>
          <jip-input label="سازمان تأمین‌کننده" name="psup" placeholder="org-supplier" [value]="supplier()" (valueChange)="supplier.set($event)"></jip-input>
        </jip-form-row>
        <jip-form-row>
          <jip-input label="SKU" name="psku" placeholder="sku-1" [value]="lineSku()" (valueChange)="lineSku.set($event)"></jip-input>
          <jip-input label="مقدار" name="pqty" placeholder="10" inputmode="decimal" [value]="lineQty()" (valueChange)="lineQty.set($event)"></jip-input>
          <jip-input label="قیمت واحد (ریال)" name="pprice" placeholder="100000" inputmode="numeric" [value]="linePrice()" (valueChange)="linePrice.set($event)"></jip-input>
          <jip-button variant="secondary" (clicked)="addLineDraft()">افزودن قلم</jip-button>
        </jip-form-row>
        @if (lines().length > 0) {
          <ul class="lines">
            @for (l of lines(); track l.skuId) {
              <li>
                <span class="mono">{{ l.skuId }}</span> — {{ l.quantity }} × {{ l.unitPriceRial }} ریال
                <jip-button variant="ghost" size="sm" (clicked)="removeLine(l.skuId)">حذف</jip-button>
              </li>
            }
          </ul>
        }
        <jip-button variant="primary" [disabled]="creating()" (clicked)="create(code(), supplier())">
          {{ creating() ? 'در حال ثبت…' : 'ثبت سفارش' }}
        </jip-button>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست خریدها</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری خریدها…"></jip-loading-state>
        } @else if (items().length === 0) {
          <jip-empty-state
            title="خریدی ثبت نشده است."
            description="از فرم بالا اولین سفارش خرید را ثبت کنید."
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="خریدی ثبت نشده است.">
            <ng-template jipCell="code" let-o><span class="mono">{{ o.code }}</span></ng-template>
            <ng-template jipCell="status" let-o>
              <jip-badge [variant]="o.statusVariant" [label]="o.statusLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="actions" let-o>
              <jip-button variant="ghost" size="sm" (clicked)="toggleDetails(o.id)">
                {{ selectedId() === o.id ? 'بستن' : 'مشاهده' }}
              </jip-button>
            </ng-template>
          </jip-table>
        }
      </jip-card>

      @if (selectedOrder(); as order) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات سفارش <span class="mono">{{ order.code }}</span></h2>
            <jip-button variant="ghost" size="sm" (clicked)="selectedId.set(null)">بستن جزئیات</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>کد</dt><dd class="mono">{{ order.code }}</dd></div>
            <div class="row"><dt>تأمین‌کننده</dt><dd>{{ order.supplierOrganizationId }}</dd></div>
            <div class="row"><dt>وضعیت</dt><dd>{{ statusLabel(order.status) }}</dd></div>
            <div class="row"><dt>مبلغ کل</dt><dd>{{ orderAmountLabel(order) }}</dd></div>
            <div class="row"><dt>تاریخ ثبت</dt><dd>{{ dateLabel(order.createdAt) }}</dd></div>
          </dl>
          <jip-table [columns]="lineColumns" [rows]="lineRows()" emptyMessage="قلمی ثبت نشده است.">
            <ng-template jipCell="skuId" let-l><span class="mono">{{ l.skuId }}</span></ng-template>
          </jip-table>
        </jip-card>
      }
    </section>
  `,
  host: { dir: 'rtl' },
})
export class PurchasesComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'شماره فاکتور' },
    { key: 'supplier', label: 'تأمین‌کننده' },
    { key: 'amountLabel', label: 'مبلغ' },
    { key: 'status', label: 'وضعیت' },
    { key: 'dateLabel', label: 'تاریخ' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly lineColumns: TableColumn[] = [
    { key: 'skuId', label: 'SKU' },
    { key: 'quantityLabel', label: 'مقدار' },
    { key: 'unitPriceLabel', label: 'قیمت واحد' },
    { key: 'totalLabel', label: 'جمع' },
  ];

  readonly items = signal<PurchaseOrder[]>([]);
  readonly lines = signal<Array<{ skuId: string; quantity: string; unitPriceRial: string }>>([]);
  readonly code = signal('');
  readonly supplier = signal('');
  readonly lineSku = signal('');
  readonly lineQty = signal('');
  readonly linePrice = signal('');
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);
  readonly selectedId = signal<string | null>(null);

  readonly rows = computed<PurchaseRow[]>(() =>
    this.items().map((o) => ({
      id: o.id,
      code: o.code,
      supplier: o.supplierOrganizationId,
      amountLabel: this.orderAmountLabel(o),
      statusLabel: this.statusLabel(o.status),
      statusVariant: purchaseStatusVariant(o.status),
      dateLabel: this.dateLabel(o.createdAt),
    })),
  );

  readonly selectedOrder = computed(
    () => this.items().find((o) => o.id === this.selectedId()) ?? null,
  );

  readonly lineRows = computed<PurchaseLineRow[]>(() => {
    const order = this.selectedOrder();
    if (order === null) return [];
    return order.lines.map((l) => {
      const qty = Number(l.quantity);
      const unit = Number(l.unitPriceRial ?? 0);
      const computedTotal = Number.isFinite(qty) && Number.isFinite(unit) ? qty * unit : NaN;
      const total = l.totalRial !== undefined && l.totalRial.length > 0 ? l.totalRial : computedTotal;
      return {
        skuId: l.skuId,
        quantityLabel: toPersianDigits(l.quantity),
        unitPriceLabel: this.money(l.unitPriceRial),
        totalLabel: this.money(total),
      };
    });
  });

  ngOnInit(): void {
    void this.refresh();
  }

  statusLabel(status: string): string {
    return PURCHASE_STATUS_LABEL[status] ?? status;
  }

  money(raw: string | number | undefined): string {
    if (raw === undefined) return '—';
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n)) return typeof raw === 'string' && raw.length > 0 ? raw : '—';
    try {
      return formatRial(n);
    } catch {
      return toPersianDigits(String(raw));
    }
  }

  orderAmountLabel(order: PurchaseOrder): string {
    if (order.totalRial !== undefined && order.totalRial.length > 0) {
      return this.money(order.totalRial);
    }
    let total = 0;
    let hasValue = false;
    for (const l of order.lines) {
      const qty = Number(l.quantity);
      const unit = Number(l.unitPriceRial ?? 0);
      if (Number.isFinite(qty) && Number.isFinite(unit)) {
        total += qty * unit;
        hasValue = true;
      }
    }
    return hasValue ? this.money(total) : '—';
  }

  private dateLabel(raw: string | undefined): string {
    if (raw === undefined || raw.length === 0) return '—';
    try {
      return formatDateJalali(raw);
    } catch {
      return raw;
    }
  }

  scrollToForm(): void {
    if (typeof document !== 'undefined') {
      const form = document.getElementById('purchase-form');
      if (form !== null) {
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  toggleDetails(id: string): void {
    this.selectedId.update((current) => (current === id ? null : id));
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listPurchaseOrders());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  addLineDraft(): void {
    const skuId = this.lineSku().trim();
    const quantity = this.lineQty().trim();
    const unitPriceRial = this.linePrice().trim();
    if (skuId.length === 0 || quantity.length === 0 || unitPriceRial.length === 0) {
      return;
    }
    const line = { skuId: skuId, quantity: quantity, unitPriceRial: unitPriceRial };
    this.lines.update((prev) => prev.concat([line]));
    this.lineSku.set('');
    this.lineQty.set('');
    this.linePrice.set('');
  }

  removeLine(skuId: string): void {
    this.lines.update((prev) => prev.filter((l) => l.skuId !== skuId));
  }

  async create(code: string, supplierOrganizationId: string): Promise<void> {
    if (code.trim().length === 0 || supplierOrganizationId.trim().length === 0 || this.lines().length === 0) {
      this.error.set('کد، تأمین‌کننده و دست‌کم یک قلم الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createPurchaseOrder({
        code: code.trim(),
        supplierOrganizationId: supplierOrganizationId.trim(),
        lines: this.lines(),
      });
      this.code.set('');
      this.supplier.set('');
      this.lines.set([]);
      this.toast.success('سفارش خرید با موفقیت ثبت شد.');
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
