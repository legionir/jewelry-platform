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
  SelectComponent,
  TableCellDirective,
  TableComponent,
  ToastService,
} from '@jip/design-system-angular';
import { formatDateJalali, formatRial } from '@jip/formatting';
import { KeifiApiService } from '../../core/keifi-api.service';
import type { PosTransaction } from '../../core/keifi-api.service';

type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

const POS_TYPE_LABEL: Record<string, string> = {
  sale: 'فروش',
  return: 'مرجوعی',
  conversion: 'تبدیل',
};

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
 * صفحه صندوق کیفی: فروش، مرجوعی و تبدیل. هر تراکنش، دفتر مالی و
 * وزنی را با reference صحیح به‌روزرسانی می‌کند و به سند مبنا متصل است.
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
        title="صندوق صنفی"
        subtitle="ثبت فروش، مرجوعی و تبدیل با مبلغ کل و نرخ لحظه‌ای."
      >
        <jip-button variant="secondary" (clicked)="scrollToList()">فهرست تراکنش‌ها</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">تراکنش جدید</h2>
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
            placeholder="5000000"
            inputmode="decimal"
            [value]="amount()"
            (valueChange)="amount.set($event)"
          ></jip-input>
          <jip-input
            label="نرخ لحظه‌ای (ریال)"
            name="prate"
            placeholder="25000000"
            inputmode="decimal"
            [value]="rate()"
            (valueChange)="rate.set($event)"
          ></jip-input>
          <jip-button variant="primary" [disabled]="creating()" (clicked)="create(type(), amount(), rate())">
            {{ creating() ? 'در حال ثبت…' : 'ثبت تراکنش' }}
          </jip-button>
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg" id="tx-list">
        <div class="section-head">
          <h2 class="section-title">فهرست تراکنش‌ها</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری تراکنش‌ها…"></jip-loading-state>
        } @else if (rows().length === 0) {
          <jip-empty-state
            title="تراکنشی ثبت نشده است."
            description="از فرم بالا اولین تراکنش صندوق را ثبت کنید."
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="تراکنشی ثبت نشده است.">
            <ng-template jipCell="number" let-t><span class="mono">{{ t.number }}</span></ng-template>
            <ng-template jipCell="amountLabel" let-t>{{ t.amountLabel }}</ng-template>
            <ng-template jipCell="rateLabel" let-t>{{ t.rateLabel }}</ng-template>
            <ng-template jipCell="status" let-t>
              <jip-badge [variant]="t.statusVariant" [label]="t.statusLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="timeLabel" let-t>{{ t.timeLabel }}</ng-template>
            <ng-template jipCell="actions" let-t>
              <jip-button variant="ghost" size="sm" (clicked)="toggleDetails(t.id)">
                {{ selectedId() === t.id ? 'بستن' : 'جزئیات' }}
              </jip-button>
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
            <div class="row">
              <dt>شناسه</dt>
              <dd class="mono">{{ t.id }}</dd>
            </div>
            <div class="row">
              <dt>نوع</dt>
              <dd>{{ t.typeLabel }}</dd>
            </div>
            <div class="row">
              <dt>مبلغ</dt>
              <dd>{{ t.amountLabel }}</dd>
            </div>
            <div class="row">
              <dt>نرخ لحظه‌ای</dt>
              <dd>{{ t.rateLabel }}</dd>
            </div>
            <div class="row">
              <dt>وضعیت</dt>
              <dd>{{ t.statusLabel }}</dd>
            </div>
          </dl>
        </jip-card>
      }
    </section>
  `,
  host: { dir: 'rtl' },
})
export class PosComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'number', label: 'شماره' },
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
  readonly amount = signal('');
  readonly rate = signal('');
  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);
  readonly selectedId = signal<string | null>(null);

  readonly rows = computed<PosRow[]>(() =>
    this.items().map((t) => {
      const meta = POS_STATUS[t.status ?? 'completed'] ?? {
        label: 'ثبت‌شده',
        variant: 'success' as StatusVariant,
      };
      return {
        id: t.id,
        number: 'TRX-' + t.id.slice(0, 6).toUpperCase(),
        typeLabel: this.posTypeFa(t.type),
        amountLabel: this.money(t.totalAmount),
        rateLabel: t.rateSnapshot !== undefined && t.rateSnapshot.length > 0 ? this.money(t.rateSnapshot) : '—',
        statusLabel: meta.label,
        statusVariant: meta.variant,
        timeLabel: this.date(t.createdAt),
      };
    }),
  );

  readonly selectedRow = computed<PosRow | null>(() => {
    const id = this.selectedId();
    if (id === null) return null;
    return this.rows().find((r) => r.id === id) ?? null;
  });

  posTypeFa(type: string): string {
    return POS_TYPE_LABEL[type] ?? type;
  }

  money(raw: string): string {
    try {
      return formatRial(raw);
    } catch {
      return raw;
    }
  }

  date(raw: string | undefined): string {
    if (raw === undefined) return '—';
    try {
      return formatDateJalali(raw, { hour: '2-digit', minute: '2-digit' });
    } catch {
      return raw;
    }
  }

  scrollToList(): void {
    if (typeof document !== 'undefined') {
      const list = document.getElementById('tx-list');
      if (list !== null) {
        list.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  toggleDetails(id: string): void {
    this.selectedId.update((current) => (current === id ? null : id));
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
      this.error.set(err instanceof Error ? err.message : 'خطا در دریافت تراکنش‌ها. لطفاً دوباره تلاش کنید.');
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
      this.amount.set('');
      this.rate.set('');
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
