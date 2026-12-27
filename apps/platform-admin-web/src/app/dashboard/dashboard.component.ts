import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  SkeletonComponent,
  StatCardComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { toPersianDigits } from '@jip/formatting';
import { BillingApiService } from '../core/billing-api.service';
import { PlatformApiService } from '../core/platform-api.service';
import { tenantStatus } from '../pages/status-labels';

type TenantRow = {
  name: string;
  plan: string;
  status: string;
  tone: string;
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SkeletonComponent,
    StatCardComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './dashboard.component.html',
  host: { dir: 'rtl' },
})
export class DashboardComponent {
  private readonly billing = inject(BillingApiService);
  private readonly platform = inject(PlatformApiService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly activeTenants = signal(0);
  readonly activeSubs = signal(0);
  readonly overdueInvoices = signal(0);
  readonly openTickets = signal(0);
  readonly recent = signal<TenantRow[]>([]);

  readonly columns = [
    { key: 'name', label: 'مستأجر' },
    { key: 'plan', label: 'پلن' },
    { key: 'status', label: 'وضعیت' },
  ];

  readonly hasRecent = computed(() => this.recent().length > 0);

  digits(value: number): string {
    return toPersianDigits(String(value));
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [revenue, tenants, tickets] = await Promise.all([
        this.billing.getRevenue(),
        this.platform.listTenants(),
        this.platform.listTickets(),
      ]);
      this.activeTenants.set(tenants.items.filter((t) => t.status === 'active').length);
      this.activeSubs.set(revenue.counts.active);
      this.overdueInvoices.set(revenue.overdueCount);
      this.openTickets.set(tickets.filter((t) => t.status !== 'resolved').length);
      this.recent.set(
        tenants.items.slice(0, 5).map((t) => {
          const meta = tenantStatus(t.status);
          return { name: t.name, plan: t.planCode, status: meta.label, tone: meta.tone };
        }),
      );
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
