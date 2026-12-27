import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  FormRowComponent,
  InputComponent,
  PageHeaderComponent,
  SkeletonComponent,
  StatCardComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatDateJalali, formatRial, toPersianDigits } from '@jip/formatting';
import { BillingApiService } from '../../core/billing-api.service';
import type { RevenueReport } from '../../core/billing-api.service';
import { subscriptionStatus } from '../status-labels';

interface StatusRow {
  [key: string]: string | number;
  key: string;
  status: string;
  count: string;
  share: string;
  tone: string;
}

/** تاریخ محلی به‌صورت YYYY-MM-DD برای input[type=date]. */
function localIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

const COUNT_KEYS: (keyof RevenueReport['counts'])[] = [
  'active',
  'trial',
  'pastDue',
  'grace',
  'suspended',
  'canceled',
  'expired',
];

const COUNT_STATUS_KEY: Record<keyof RevenueReport['counts'], string> = {
  active: 'active',
  trial: 'trial',
  pastDue: 'past_due',
  grace: 'grace',
  suspended: 'suspended',
  canceled: 'canceled',
  expired: 'expired',
};

/**
 * گزارش درآمد پلتفرم (BIZ-08): MRR، ARR، دریافتی، معوق و تفکیک وضعیت اشتراک‌ها.
 * داده از `GET /billing/revenue` و صرفاً برای ادمین پلتفرم (کلید پلتفرم).
 */
@Component({
  selector: 'app-billing-reports',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    FormRowComponent,
    InputComponent,
    PageHeaderComponent,
    SkeletonComponent,
    StatCardComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './billing-reports.component.html',
  host: { dir: 'rtl' },
})
export class BillingReportsComponent implements OnInit {
  private readonly api = inject(BillingApiService);

  readonly from = signal(localIsoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  readonly to = signal(localIsoDate(new Date()));
  readonly report = signal<RevenueReport | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly periodLabel = computed(() => {
    const r = this.report();
    if (r === null) return '';
    return formatDateJalali(r.from) + ' تا ' + formatDateJalali(r.to);
  });

  readonly statusRows = computed<StatusRow[]>(() => {
    const r = this.report();
    if (r === null) return [];
    const total = COUNT_KEYS.reduce((sum, key) => sum + r.counts[key], 0);
    return COUNT_KEYS.map((key) => {
      const meta = subscriptionStatus(COUNT_STATUS_KEY[key]);
      const count = r.counts[key];
      const share = total === 0 ? 0 : Math.round((count / total) * 100);
      return {
        key,
        status: meta.label,
        count: toPersianDigits(String(count)),
        share: toPersianDigits(String(share)) + '٪',
        tone: meta.tone,
      };
    });
  });

  readonly statusColumns = [
    { key: 'status', label: 'وضعیت اشتراک' },
    { key: 'count', label: 'تعداد', align: 'end' as const },
    { key: 'share', label: 'سهم', align: 'end' as const },
  ];

  ngOnInit(): void {
    void this.load();
  }

  readonly paidShare = computed(() => {
    const r = this.report();
    if (r === null) return 0;
    const total = r.collectedRial + r.outstandingRial;
    return total === 0 ? 0 : Math.round((r.collectedRial / total) * 100);
  });

  money(value: number): string {
    return formatRial(value);
  }

  digits(value: number | string): string {
    return toPersianDigits(String(value));
  }

  setFrom(value: string): void {
    this.from.set(value);
  }

  setTo(value: string): void {
    this.to.set(value);
  }

  async load(): Promise<void> {
    const from = this.from().trim();
    const to = this.to().trim();
    if (from.length > 0 && to.length > 0 && from > to) {
      this.error.set('تاریخ شروع نباید بعد از تاریخ پایان باشد.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await this.api.getRevenue(
        from.length > 0 ? from : undefined,
        to.length > 0 ? to : undefined,
      );
      this.report.set(result);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری گزارش');
    } finally {
      this.loading.set(false);
    }
  }
}
