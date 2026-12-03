import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatDateJalali } from '@jip/formatting';
import { TableComponent } from '@jip/design-system-angular';
import { BadgeComponent } from '@jip/design-system-angular';
import { ButtonComponent } from '@jip/design-system-angular';
import { AlertComponent } from '@jip/design-system-angular';
import { BillingApiService, Subscription } from '../../../core/billing-api.service';

@Component({
  selector: 'app-subscriptions-list',
  standalone: true,
  imports: [CommonModule, RouterLink, TableComponent, BadgeComponent, ButtonComponent, AlertComponent],
  templateUrl: './subscriptions-list.component.html',
  styleUrl: './subscriptions-list.component.scss',
  host: { dir: 'rtl' },
})
export class SubscriptionsListComponent {
  private readonly api = inject(BillingApiService);

  readonly subscriptions = signal<Subscription[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly columns = [
    { key: 'organization', label: 'سازمان', align: 'start' as const },
    { key: 'plan', label: 'پلن', align: 'start' as const },
    { key: 'status', label: 'وضعیت', align: 'center' as const },
    { key: 'currentPeriodEnd', label: 'انتها دوره', align: 'center' as const },
    { key: 'actions', label: 'عملیات', align: 'center' as const },
  ];

  async ngOnInit(): Promise<void> {
    try {
      const data = await firstValueFrom(this.api.listSubscriptions());
      this.subscriptions(data ?? []);
    } catch {
      this.error('خطا در بارگذاری لیست اشتراک‌ها');
    } finally {
      this.loading(false);
    }
  }

  readonly tableRows = computed(() =>
    this.subscriptions().map((s) => ({
      organization: s.organizationId,
      plan: s.planId,
      status: s.status,
      currentPeriodEnd: s.currentPeriodEnd ? formatDateJalali(s.currentPeriodEnd) : '—',
      actions: s.id,
    }))
  );

  statusVariant(status: string): 'success' | 'warning' | 'danger' | 'info' {
    switch (status) {
      case 'active': return 'success';
      case 'trial': return 'info';
      case 'past_due': return 'warning';
      case 'suspended': return 'danger';
      case 'canceled': return 'danger';
      default: return 'info';
    }
  }

  trackById = (_: number, item: Subscription): string => item.id;
}
