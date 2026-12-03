import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { CardComponent } from '@jip/design-system-angular';
import { BillingApiService, Subscription, Invoice } from '../../../core/billing-api.service';

@Component({
  selector: 'app-billing-reports',
  standalone: true,
  imports: [CommonModule, CardComponent],
  templateUrl: './billing-reports.component.html',
  styleUrl: './billing-reports.component.scss',
  host: { dir: 'rtl' },
})
export class BillingReportsComponent {
  private readonly api = inject(BillingApiService);

  readonly subscriptions = signal<Subscription[]>([]);
  readonly invoices = signal<Invoice[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const [subs, invs] = await Promise.all([
        firstValueFrom(this.api.listSubscriptions()),
        firstValueFrom(this.api.listInvoices('org-default')),
      ]);
      this.subscriptions(subs ?? []);
      this.invoices(invs ?? []);
    } catch {
      this.error('خطا در بارگذاری گزارش‌ها');
    } finally {
      this.loading(false);
    }
  }

  readonly activeCount = computed(() => this.subscriptions().filter((s) => s.status === 'active').length);
  readonly trialCount = computed(() => this.subscriptions().filter((s) => s.status === 'trial').length);
  readonly overdueCount = computed(() => this.subscriptions().filter((s) => s.status === 'past_due' || s.status === 'suspended').length);
  readonly canceledCount = computed(() => this.subscriptions().filter((s) => s.status === 'canceled').length);

  readonly monthlyRevenue = computed(() =>
    this.invoices()
      .filter((inv) => inv.status === 'paid')
      .reduce((sum, inv) => sum + inv.amountRial, 0)
  );

  readonly churnRate = computed(() => {
    const total = this.subscriptions().length;
    if (total === 0) return 0;
    return (this.canceledCount() / total) * 100;
  });
}
