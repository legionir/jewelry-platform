import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatDateJalali } from '@jip/formatting';
import { CardComponent } from '@jip/design-system-angular';
import { BadgeComponent } from '@jip/design-system-angular';
import { ButtonComponent } from '@jip/design-system-angular';
import { AlertComponent } from '@jip/design-system-angular';
import { BillingApiService, Subscription } from '../../../core/billing-api.service';

@Component({
  selector: 'app-subscription-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, CardComponent, BadgeComponent, ButtonComponent, AlertComponent],
  templateUrl: './subscription-detail.component.html',
  styleUrl: './subscription-detail.component.scss',
  host: { dir: 'rtl' },
})
export class SubscriptionDetailComponent {
  private readonly api = inject(BillingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly subscription = signal<Subscription | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error('شناسه اشتراک مشخص نشده است');
      this.loading(false);
      return;
    }
    try {
      const s = await firstValueFrom(this.api.getSubscription(id));
      this.subscription(s ?? null);
    } catch {
      this.error('خطا در بارگذاری جزئیات اشتراک');
    } finally {
      this.loading(false);
    }
  }

  readonly statusLabel = computed(() => {
    const s = this.subscription();
    return s ? s.status : '—';
  });

  readonly periodEndLabel = computed(() => {
    const s = this.subscription();
    return s && s.currentPeriodEnd ? formatDateJalali(s.currentPeriodEnd) : '—';
  });

  readonly canCancel = computed(() => {
    const s = this.subscription();
    return s ? s.status === 'active' || s.status === 'trial' : false;
  });

  readonly canReactivate = computed(() => {
    const s = this.subscription();
    return s ? s.status === 'canceled' || s.status === 'suspended' : false;
  });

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

  async onCancel(): Promise<void> {
    const s = this.subscription();
    if (!s) return;
    this.saving(true);
    try {
      await firstValueFrom(this.api.cancelSubscription(s.id));
      this.router.navigate(['/subscriptions']);
    } catch {
      this.error('خطا در لغو اشتراک');
    } finally {
      this.saving(false);
    }
  }

  async onReactivate(): Promise<void> {
    const s = this.subscription();
    if (!s) return;
    this.saving(true);
    try {
      await firstValueFrom(this.api.reactivateSubscription(s.id));
      this.router.navigate(['/subscriptions']);
    } catch {
      this.error('خطا در فعال‌سازی مجدد');
    } finally {
      this.saving(false);
    }
  }

  async onApplyEvent(event: string): Promise<void> {
    const s = this.subscription();
    if (!s) return;
    this.saving(true);
    try {
      await firstValueFrom(this.api.handleSubscriptionEvent({ subscriptionId: s.id, event }));
      this.router.navigate(['/subscriptions']);
    } catch {
      this.error('خطا در اعمال رویداد');
    } finally {
      this.saving(false);
    }
  }
}
