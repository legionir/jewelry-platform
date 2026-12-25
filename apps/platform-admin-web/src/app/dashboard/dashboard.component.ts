import { Component, computed, inject, signal } from '@angular/core';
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
import { BillingApiService } from '../core/billing-api.service';
import { PlatformApiService } from '../core/platform-api.service';

const TENANT_STATUS_LABEL: Record<string, string> = { active: 'فعال', suspended: 'معلق' };

type TenantRow = {
  name: string;
  plan: string;
  status: string;
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, StatCardComponent, PageHeaderComponent, SkeletonComponent, SpinnerComponent, TableComponent, TextComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  host: { dir: 'rtl' },
})
export class DashboardComponent {
  private readonly billing = inject(BillingApiService);
  private readonly platform = inject(PlatformApiService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly planTotal = signal(0);
  readonly tenantTotal = signal(0);
  readonly ticketTotal = signal(0);
  readonly providerTotal = signal(0);
  readonly recent = signal<TenantRow[]>([]);

  readonly columns = [
    { key: 'name', label: 'مستأجر' },
    { key: 'plan', label: 'پلن' },
    { key: 'status', label: 'وضعیت' },
  ];

  readonly hasRecent = computed(() => this.recent().length > 0);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [plans, tenants, tickets, providers] = await Promise.all([
        this.billing.listPlans(),
        this.platform.listTenants(),
        this.platform.listTickets(),
        this.platform.listProviders(),
      ]);
      this.planTotal.set(plans.length);
      this.tenantTotal.set(tenants.total);
      this.ticketTotal.set(tickets.length);
      this.providerTotal.set(providers.length);
      this.recent.set(
        tenants.items.slice(0, 5).map((t) => ({
          name: t.name,
          plan: t.planCode,
          status: TENANT_STATUS_LABEL[t.status] ?? t.status,
        })),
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
