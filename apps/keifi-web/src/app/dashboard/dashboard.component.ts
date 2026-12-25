import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  StatCardComponent,
  PageHeaderComponent,
  SkeletonComponent,
  SpinnerComponent,
  TableComponent,
  TextComponent,
} from '@jip/design-system-angular';
import { KeifiApiService } from '../core/keifi-api.service';

const TRADE_STATUS_FA: Record<string, string> = { draft: 'پیش‌نویس', submitted: 'ثبت‌شده', confirmed: 'تأییدشده', in_progress: 'در جریان', delivered: 'تحویل‌شده', completed: 'تکمیل‌شده', cancelled: 'لغوشده', disputed: 'مورد اختلاف' };

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, StatCardComponent, PageHeaderComponent, SkeletonComponent, SpinnerComponent, TableComponent, TextComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  host: { dir: 'rtl' },
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly router = inject(Router);

  readonly templates = signal(0);
  readonly trades = signal(0);
  readonly pos = signal(0);
  readonly repairs = signal(0);
  readonly recentTrades = signal<Array<{ title: string; weight: string; status: string }>>([]);
  readonly recentColumns = [
    { key: 'title', label: 'عنوان' },
    { key: 'weight', label: 'وزن (گرم)' },
    { key: 'status', label: 'وضعیت' },
  ];
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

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
      this.templates.set(results[0].length);
      this.trades.set(results[1].length);
      this.recentTrades.set(
        results[1].slice(0, 5).map((t) => ({ title: t.title, weight: t.declaredWeightG ?? '—', status: TRADE_STATUS_FA[t.status] ?? t.status })),
      );
      this.pos.set(results[2].length);
      this.repairs.set(results[3].length);
    } catch {
      this.error.set('خطا در بارگذاری داشبورد؛ اتصال را بررسی کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  go(path: string): void {
    void this.router.navigate([path]);
  }
}
