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
  ToastService,
} from '@jip/design-system-angular';
import { formatDateJalali, formatRial } from '@jip/formatting';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PosTransaction } from '../../core/retailer-api.service';
import { POS_TYPE_LABEL, posTypeVariant } from '../status-labels';
import type { StatusVariant } from '../status-labels';

const POS_STATUS: Record<string, { label: string; variant: StatusVariant }> = {
  completed: { label: 'ثبت‌شده', variant: 'success' },
  pending: { label: 'در انتظار تأیید', variant: 'warning' },
  cancelled: { label: 'لغوشده', variant: 'danger' },
};

type PosRow = {
  id: string;
  number: string;
  typeLabel: string;
  amountLabel: string;
  rateLabel: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  timeLabel: string;
};

/**
 * صفحه صندوق فروش (POS) اپ خرده‌فروش.
 * ثبت فروش حضوری طلا و جواهر با مبلغ کل و نرخ لحظه‌ای.
 */
@Component({
  selector: 'app-pos',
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
      <jip-page-header
        [level]="1"
        title="صندوق فروش"
        subtitle="ثبت فروش حضوری طلا و جواهر: مبلغ کل و نرخ لحظه‌ای، صدور تراکنش."
      >
        <jip-button variant="secondary" (clicked)="scrollToList()">فروش‌های ثبت‌شده</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فروش جدید</h2>
        </div>
        <jip-form-row>
          <jip-select
            label="نوع تراکنش"
            name="ptype"
            [options]="typeOptions"
            [value]="type()"
            (valueChange)="type.set($event)"
          ></jip-select>
          <jip-input
            label="مبلغ کل (ریال)"
            name="pamount"
            placeholder="۱۲٬۵۰۰٬۰۰۰"
            inputmode="decimal"
            [value]="totalAmount()"
            (valueChange)="totalAmount.set($event)"
          ></jip-input>
          <jip-input
            label="نرخ لحظه‌ای (ریال)"
            name="prate"
            placeholder="۴۲۰٬۰۰۰"
            inputmode="decimal"
            [value]="rateSnapshot()"
            (valueChange)="rateSnapshot.set($event)"
          ></jip-input>
          <jip-button variant="primary" [disabled]="creating()" (clicked)="create(type(), totalAmount(), rateSnapshot())">
            {{ creating() ? 'در حال ثبت…' : 'ثبت فروش' }}
          </jip-button>
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg" id="tx-list">
        <div class="section-head">
          <h2 class="section-title">فروش‌های ثبت‌شده</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری تراکنش‌ها…"></jip-loading-state>
        } @else if (rows().length === 0) {
          <jip-empty-state
            title="فروشی ثبت نشده است."
            description="از فرم بالا اولین تراکنش صندوق را ثبت کنید."
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="فروشی ثبت نشده است.">
            <ng-template jipCell="number" let-t><span class="mono">{{ t.number }}</span></ng-template>
            <ng-template jipCell="amountLabel" let-t>{{ t.amountLabel }}</ng-template>
            <ng-template jipCell="rateLabel" let-t>{{ t.rateLabel }}</ng-template>
            <ng-template jipCell="status" let-t>
              <jip-badge [variant]="t.statusVariant" [label]="t.statusLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="timeLabel" let-t>{{ t.timeLabel }}</ng-template>
            <ng-template jipCell="actions" let-t>
              <div class="op-actions">
                <jip-button variant="secondary" size="sm" (clicked)="goRefunds()">مرجوعی</jip-button>
                <jip-button variant="ghost" size="sm" (clicked)="toggleDetails(t.id)">
                  {{ selectedId() === t.id ? 'بستن' : 'جزئیات' }}
                </jip-button>
              </div>
            </ng-template>
          </jip-table>
        }
      </jip-card>

      @if (selectedRow(); as t) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات تراکنش {{ t.number }}</h2>
            <jip-button variant="ghost" size="sm" (clicked)="selectedId.set(null)">بستن جزئیات</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>شناسه</dt><dd class="mono">{{ t.id }}</dd></div>
            <div class="row"><dt>نوع</dt><dd>{{ t.typeLabel }}</dd></div>
            <div class="row"><dt>مبلغ</dt><dd>{{ t.amountLabel }}</dd></div>
            <div class="row"><dt>نرخ لحظه‌ای</dt><dd>{{ t.rateLabel }}</dd></div>
            <div class="row"><dt>وضعیت</dt><dd>{{ t.statusLabel }}</dd></div>
          </dl>
        </jip-card>
      }
    </section>
  `,
  host: { dir: 'rtl' },
})
export class PosComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'number', label: 'شماره فاکتور' },
    { key: 'typeLabel', label: 'نوع' },
    { key: 'amountLabel', label: 'مبلغ' },
    { key: 'rateLabel', label: 'نرخ' },
    { key: 'status', label: 'وضعیت' },
    { key: 'timeLabel', label: 'زمان' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly typeOptions = [
    { value: 'sale', label: 'فروش' },
    { value: 'return', label: 'مرجوعی' },
    { value: 'conversion', label: 'تبدیل' },
  ];
  readonly type = signal('sale');
  readonly totalAmount = signal('');
  readonly rateSnapshot = signal('');
  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);
  readonly selectedId = signal<string | null>(null);

  readonly rows = computed<PosRow[]>(() =>
    this.items().map((t) => {
      const typeLabel = POS_TYPE_LABEL[t.type] ?? t.type;
      const meta = t.status !== undefined ? POS_STATUS[t.status] : undefined;
      return {
        id: t.id,
        number: '#' + t.id.slice(0, 8),
        typeLabel,
        amountLabel: this.money(t.totalAmount),
        rateLabel: t.rateSnapshot !== undefined && t.rateSnapshot.length > 0 ? this.money(t.rateSnapshot) : '—',
        statusLabel: meta !== undefined ? meta.label : typeLabel,
        statusVariant: meta !== undefined ? meta.variant : posTypeVariant(t.type),
        timeLabel: this.dateTime(t.createdAt),
      };
    }),
  );

  readonly selectedRow = computed(() => this.rows().find((r) => r.id === this.selectedId()) ?? null);

  ngOnInit(): void {
    void this.refresh();
  }

  private money(raw: string): string {
    try {
      return formatRial(raw);
    } catch {
      return raw;
    }
  }

  private dateTime(raw: string | undefined): string {
    if (raw === undefined || raw.length === 0) return '—';
    try {
      return formatDateJalali(raw, { hour: '2-digit', minute: '2-digit' });
    } catch {
      return raw;
    }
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
    if (type.trim().length === 0 || totalAmount.trim().length === 0 || rateSnapshot.trim().length === 0) {
      this.error.set('نوع تراکنش، مبلغ کل و نرخ لحظه‌ای الزامی‌اند.');
      this.toast.error('نوع تراکنش، مبلغ کل و نرخ لحظه‌ای الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createPosTransaction({
        type: type,
        total_amount: totalAmount.trim(),
        rate_snapshot: rateSnapshot.trim(),
      });
      this.totalAmount.set('');
      this.rateSnapshot.set('');
      await this.refresh();
      this.toast.success('تراکنش با موفقیت ثبت شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت تراکنش';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }

  toggleDetails(id: string): void {
    this.selectedId.update((current) => (current === id ? null : id));
  }

  scrollToList(): void {
    if (typeof document !== 'undefined') {
      const list = document.getElementById('tx-list');
      if (list !== null) {
        list.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  goRefunds(): void {
    void this.router.navigate(['/refunds']);
  }
}
