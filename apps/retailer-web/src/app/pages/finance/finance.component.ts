import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  SkeletonComponent,
  StatCardComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatDateJalali, formatRial, toPersianDigits } from '@jip/formatting';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PosTransaction } from '../../core/retailer-api.service';
import { POS_TYPE_LABEL, posTypeVariant } from '../status-labels';
import type { StatusVariant } from '../status-labels';

type TransactionRow = {
  id: string;
  number: string;
  typeLabel: string;
  amountLabel: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  timeLabel: string;
};

type DailyRow = {
  date: string;
  count: string;
  salesLabel: string;
  returnsLabel: string;
  netLabel: string;
};

/**
 * صفحه مالی خرده‌فروش: جمع‌بندی فروش، مرجوعی/تبدیل و خالص صندوق
 * از تراکنش‌های واقعی POS.
 */
@Component({
  selector: 'app-finance',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SkeletonComponent,
    StatCardComponent,
    TableCellDirective,
    TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header
        [level]="1"
        title="مالی"
        subtitle="جمع‌بندی فروش، مرجوعی/تبدیل و خالص صندوق از تراکنش‌های واقعی."
      >
        <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }

      @if (loading()) {
        <div class="kpi-grid">
          @for (n of skeletons; track n) {
            <jip-skeleton shape="rect" width="100%" height="96px"></jip-skeleton>
          }
        </div>
        <jip-skeleton shape="rect" width="100%" height="220px"></jip-skeleton>
      } @else if (items().length === 0) {
        <jip-card padding="lg">
          <jip-empty-state
            title="تراکنشی ثبت نشده است."
            description="پس از ثبت فروش در صندوق، گزارش‌ها اینجا نمایش داده می‌شوند."
          ></jip-empty-state>
        </jip-card>
      } @else {
        <div class="kpi-grid">
          <jip-stat-card
            label="فروش کل"
            [value]="money(totalSales())"
            hint="جمع تراکنش‌های فروش"
            tone="primary"
          ></jip-stat-card>
          <jip-stat-card
            label="مرجوعی"
            [value]="money(totalReturns())"
            hint="جمع اسناد مرجوعی"
            tone="danger"
          ></jip-stat-card>
          <jip-stat-card
            label="تبدیل"
            [value]="money(totalConversions())"
            hint="جمع اسناد تبدیل"
            tone="warning"
          ></jip-stat-card>
          <jip-stat-card
            label="خالص صندوق"
            [value]="money(netTotal())"
            hint="فروش منهای مرجوعی و تبدیل"
            tone="success"
          ></jip-stat-card>
        </div>

        <div class="grid2">
          <jip-card padding="lg">
            <div class="section-head">
              <h2 class="section-title">فروش به تفکیک روز</h2>
            </div>
            @if (dailyRows().length === 0) {
              <jip-empty-state
                title="تاریخ ثبت برای تراکنش‌ها موجود نیست."
                description="با ثبت تراکنش‌های جدید، تفکیک روزانه نمایش داده می‌شود."
              ></jip-empty-state>
            } @else {
              <jip-table [columns]="dailyColumns" [rows]="dailyRows()" emptyMessage="داده‌ای برای نمایش نیست."></jip-table>
            }
          </jip-card>

          <jip-card padding="lg">
            <div class="section-head">
              <h2 class="section-title">تراکنش‌های اخیر</h2>
            </div>
            <jip-table [columns]="txColumns" [rows]="recentRows()" emptyMessage="تراکنشی ثبت نشده است.">
              <ng-template jipCell="number" let-t><span class="mono">{{ t.number }}</span></ng-template>
              <ng-template jipCell="status" let-t>
                <jip-badge [variant]="t.statusVariant" [label]="t.statusLabel"></jip-badge>
              </ng-template>
            </jip-table>
          </jip-card>
        </div>
      }
    </section>
  `,
  host: { dir: 'rtl' },
})
export class FinanceComponent implements OnInit {
  private readonly api = inject(RetailerApiService);

  readonly skeletons = [1, 2, 3, 4];
  readonly dailyColumns: TableColumn[] = [
    { key: 'date', label: 'تاریخ' },
    { key: 'count', label: 'تعداد' },
    { key: 'salesLabel', label: 'فروش' },
    { key: 'returnsLabel', label: 'مرجوعی' },
    { key: 'netLabel', label: 'خالص' },
  ];
  readonly txColumns: TableColumn[] = [
    { key: 'number', label: 'شماره' },
    { key: 'typeLabel', label: 'نوع' },
    { key: 'amountLabel', label: 'مبلغ' },
    { key: 'status', label: 'وضعیت' },
    { key: 'timeLabel', label: 'زمان' },
  ];
  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly totalSales = computed(() => this.sumOf('sale'));
  readonly totalReturns = computed(() => this.sumOf('return'));
  readonly totalConversions = computed(() => this.sumOf('conversion'));
  readonly netTotal = computed(
    () => this.totalSales() - this.totalReturns() - this.totalConversions(),
  );

  readonly rows = computed<TransactionRow[]>(() =>
    this.items().map((t) => ({
      id: t.id,
      number: '#' + t.id.slice(0, 8),
      typeLabel: POS_TYPE_LABEL[t.type] ?? t.type,
      amountLabel: this.moneyFromString(t.totalAmount),
      statusLabel: POS_TYPE_LABEL[t.type] ?? t.type,
      statusVariant: posTypeVariant(t.type),
      timeLabel: this.dateTime(t.createdAt),
    })),
  );
  readonly recentRows = computed(() => this.rows().slice(0, 5));

  readonly dailyRows = computed<DailyRow[]>(() => {
    const groups = new Map<string, { count: number; sales: number; returns: number }>();
    for (const t of this.items()) {
      if (t.createdAt === undefined || t.createdAt.length === 0) continue;
      const key = t.createdAt.slice(0, 10);
      const current = groups.get(key) ?? { count: 0, sales: 0, returns: 0 };
      current.count += 1;
      const amount = this.toNumber(t.totalAmount);
      if (t.type === 'sale') {
        current.sales += amount;
      } else if (t.type === 'return' || t.type === 'conversion') {
        current.returns += amount;
      }
      groups.set(key, current);
    }
    return Array.from(groups.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([key, value]) => ({
        date: this.dateOnly(key),
        count: toPersianDigits(String(value.count)),
        salesLabel: this.money(value.sales),
        returnsLabel: this.money(value.returns),
        netLabel: this.money(value.sales - value.returns),
      }));
  });

  ngOnInit(): void {
    void this.refresh();
  }

  private toNumber(raw: string | undefined): number {
    const n = Number(raw ?? 0);
    return Number.isFinite(n) ? n : 0;
  }

  private sumOf(type: string): number {
    let total = 0;
    for (const t of this.items()) {
      if (t.type === type) {
        total += this.toNumber(t.totalAmount);
      }
    }
    return total;
  }

  money(value: number): string {
    try {
      return formatRial(value);
    } catch {
      return toPersianDigits(String(value)) + ' ریال';
    }
  }

  private moneyFromString(raw: string | undefined): string {
    if (raw === undefined || raw.length === 0) return '—';
    const n = Number(raw);
    if (!Number.isFinite(n)) return raw;
    return this.money(n);
  }

  private dateTime(raw: string | undefined): string {
    if (raw === undefined || raw.length === 0) return '—';
    try {
      return formatDateJalali(raw, { hour: '2-digit', minute: '2-digit' });
    } catch {
      return raw;
    }
  }

  private dateOnly(raw: string): string {
    try {
      return formatDateJalali(raw);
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
}
