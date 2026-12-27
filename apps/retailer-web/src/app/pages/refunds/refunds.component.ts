import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ConfirmDialogComponent,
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

type RefundRow = {
  id: string;
  number: string;
  typeLabel: string;
  amountLabel: string;
  rateLabel: string;
  statusVariant: StatusVariant;
  timeLabel: string;
};

/**
 * صفحه مرجوعی/تبدیل خرده‌فروش: ثبت مرجوعی متصل به سند اصلی.
 * مرجوعی به سند اصلی متصل و اثر آن قابل ردیابی است.
 */
@Component({
  selector: 'app-refunds',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ConfirmDialogComponent,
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
        title="مرجوعی‌ها"
        subtitle="ثبت و پیگیری مرجوعی و تبدیل فروش‌ها"
      >
        <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">ثبت مرجوعی</h2>
        </div>
        <jip-form-row>
          <jip-select
            label="نوع"
            name="rtype"
            [options]="typeOptions"
            [value]="type()"
            (valueChange)="type.set($event)"
          ></jip-select>
          <jip-input
            label="مبلغ مرجوعی (ریال)"
            name="ramount"
            placeholder="۳٬۲۰۰٬۰۰۰"
            inputmode="decimal"
            [value]="amount()"
            (valueChange)="amount.set($event)"
          ></jip-input>
          <jip-input
            label="نرخ لحظه‌ای (ریال)"
            name="rrate"
            placeholder="۴۲۰٬۰۰۰"
            inputmode="decimal"
            [value]="rate()"
            (valueChange)="rate.set($event)"
          ></jip-input>
          <jip-button variant="primary" [disabled]="creating()" (clicked)="askSubmit(type(), amount(), rate())">
            {{ creating() ? 'در حال ثبت…' : 'ثبت مرجوعی' }}
          </jip-button>
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست مرجوعی‌ها</h2>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری مرجوعی‌ها…"></jip-loading-state>
        } @else if (rows().length === 0) {
          <jip-empty-state
            title="مرجوعی ثبت نشده است."
            description="از فرم بالا اولین مرجوعی یا تبدیل را ثبت کنید."
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="مرجوعی ثبت نشده است.">
            <ng-template jipCell="number" let-t><span class="mono">{{ t.number }}</span></ng-template>
            <ng-template jipCell="amountLabel" let-t>{{ t.amountLabel }}</ng-template>
            <ng-template jipCell="rateLabel" let-t>{{ t.rateLabel }}</ng-template>
            <ng-template jipCell="status" let-t>
              <jip-badge [variant]="t.statusVariant" [label]="t.typeLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="timeLabel" let-t>{{ t.timeLabel }}</ng-template>
            <ng-template jipCell="actions" let-t>
              <jip-button variant="ghost" size="sm" (clicked)="toggleDetails(t.id)">
                {{ selectedId() === t.id ? 'بستن' : 'مشاهده' }}
              </jip-button>
            </ng-template>
          </jip-table>
        }
      </jip-card>

      @if (selectedRow(); as t) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات سند {{ t.number }}</h2>
            <jip-button variant="ghost" size="sm" (clicked)="selectedId.set(null)">بستن جزئیات</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>شناسه</dt><dd class="mono">{{ t.id }}</dd></div>
            <div class="row"><dt>نوع</dt><dd>{{ t.typeLabel }}</dd></div>
            <div class="row"><dt>مبلغ</dt><dd>{{ t.amountLabel }}</dd></div>
            <div class="row"><dt>نرخ لحظه‌ای</dt><dd>{{ t.rateLabel }}</dd></div>
            <div class="row"><dt>زمان ثبت</dt><dd>{{ t.timeLabel }}</dd></div>
          </dl>
        </jip-card>
      }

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
    { key: 'number', label: 'شماره' },
    { key: 'typeLabel', label: 'نوع' },
    { key: 'amountLabel', label: 'مبلغ' },
    { key: 'rateLabel', label: 'نرخ' },
    { key: 'status', label: 'وضعیت' },
    { key: 'timeLabel', label: 'زمان' },
    { key: 'actions', label: 'عملیات' },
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
  readonly selectedId = signal<string | null>(null);

  readonly rows = computed<RefundRow[]>(() =>
    this.items().map((t) => ({
      id: t.id,
      number: '#' + t.id.slice(0, 8),
      typeLabel: POS_TYPE_LABEL[t.type] ?? t.type,
      amountLabel: this.money(t.totalAmount),
      rateLabel: t.rateSnapshot !== undefined && t.rateSnapshot.length > 0 ? this.money(t.rateSnapshot) : '—',
      statusVariant: posTypeVariant(t.type),
      timeLabel: this.dateTime(t.createdAt),
    })),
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
      const all = await this.api.listPosTransactions();
      this.items.set(all.filter((t) => t.type === 'return' || t.type === 'conversion'));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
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
      await this.api.createPosTransaction({
        type: pending.type,
        total_amount: pending.totalAmount,
        rate_snapshot: pending.rateSnapshot,
      });
      this.toast.success(pending.type === 'return' ? 'مرجوعی با موفقیت ثبت شد.' : 'تبدیل با موفقیت ثبت شد.');
      this.pendingSubmit.set(null);
      this.amount.set('');
      this.rate.set('');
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

  toggleDetails(id: string): void {
    this.selectedId.update((current) => (current === id ? null : id));
  }
}
