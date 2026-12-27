import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  PageHeaderComponent,
  SkeletonComponent,
  StatCardComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatWeight, toPersianDigits } from '@jip/formatting';
import { KeifiApiService } from '../core/keifi-api.service';
import type { PosTransaction, RepairOrder, Trade, TradeTemplate } from '../core/keifi-api.service';

type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

const TRADE_STATUS: Record<string, { label: string; variant: StatusVariant }> = {
  draft: { label: 'پیش‌نویس', variant: 'info' },
  pending: { label: 'در انتظار تأیید', variant: 'warning' },
  submitted: { label: 'ثبت‌شده', variant: 'warning' },
  confirmed: { label: 'تأییدشده', variant: 'success' },
  in_progress: { label: 'در جریان', variant: 'info' },
  delivered: { label: 'تحویل‌شده', variant: 'success' },
  completed: { label: 'تکمیل‌شده', variant: 'success' },
  cancelled: { label: 'لغوشده', variant: 'danger' },
  disputed: { label: 'مورد اختلاف', variant: 'danger' },
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    PageHeaderComponent,
    SkeletonComponent,
    StatCardComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './dashboard.component.html',
  host: { dir: 'rtl' },
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly router = inject(Router);

  readonly templates = signal<TradeTemplate[]>([]);
  readonly trades = signal<Trade[]>([]);
  readonly pos = signal<PosTransaction[]>([]);
  readonly repairs = signal<RepairOrder[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly skeletons = [1, 2, 3, 4];

  readonly activeTrades = computed(
    () => this.trades().filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length,
  );
  readonly activeTemplates = computed(() => this.templates().filter((t) => t.active).length);
  readonly openRepairs = computed(
    () => this.repairs().filter((r) => r.status !== 'delivered' && r.status !== 'cancelled').length,
  );

  readonly recentColumns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'title', label: 'عنوان' },
    { key: 'weight', label: 'وزن' },
    { key: 'status', label: 'وضعیت' },
  ];

  readonly recentTrades = computed(() =>
    this.trades()
      .slice(0, 5)
      .map((t) => {
        const meta = TRADE_STATUS[t.status] ?? { label: t.status, variant: 'info' as StatusVariant };
        return {
          id: t.id,
          code: 'KF-' + t.id.slice(0, 6).toUpperCase(),
          title: t.title,
          weight: this.weightLabel(t.declaredWeightG),
          statusLabel: meta.label,
          statusVariant: meta.variant,
        };
      }),
  );

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const results = await Promise.all([
        this.api.listTemplates(),
        this.api.listTrades(),
        this.api.listPosTransactions(),
        this.api.listRepairOrders(),
      ]);
      this.templates.set(results[0]);
      this.trades.set(results[1]);
      this.pos.set(results[2]);
      this.repairs.set(results[3]);
    } catch {
      this.error.set('خطا در دریافت اطلاعات داشبورد. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  digits(value: number): string {
    return toPersianDigits(String(value));
  }

  weightLabel(raw: string): string {
    const value = Number(raw);
    try {
      return Number.isFinite(value) ? formatWeight(value) : raw;
    } catch {
      return raw;
    }
  }

  go(path: string): void {
    void this.router.navigate([path]);
  }
}
