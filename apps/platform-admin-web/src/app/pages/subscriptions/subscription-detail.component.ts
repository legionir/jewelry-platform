import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  FormRowComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  SelectComponent,
} from '@jip/design-system-angular';
import { formatDateJalali, formatRial } from '@jip/formatting';
import { BillingApiService } from '../../core/billing-api.service';
import type { Subscription } from '../../core/billing-api.service';
import { subscriptionEventLabel, subscriptionStatus } from '../status-labels';

interface TimelineItem {
  label: string;
  at: string;
}

const EVENT_VALUES = [
  'PAYMENT_SUCCEEDED',
  'PAYMENT_FAILED',
  'TRIAL_ENDED',
  'GRACE_ENDED',
  'PERIOD_RENEWED',
  'CANCEL_REQUESTED',
  'REACTIVATE_REQUESTED',
];

/** جزئیات اشتراک سازمان: لغو، فعال‌سازی مجدد و اعمال رویداد چرخه. */
@Component({
  selector: 'app-subscription-detail',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    FormRowComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SelectComponent,
  ],
  templateUrl: './subscription-detail.component.html',
  host: { dir: 'rtl' },
})
export class SubscriptionDetailComponent implements OnInit {
  private readonly api = inject(BillingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly sub = signal<Subscription | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly event = signal('PAYMENT_SUCCEEDED');
  readonly eventOptions = EVENT_VALUES.map((value) => ({ value, label: subscriptionEventLabel(value) }));

  readonly timeline = computed<TimelineItem[]>(() => {
    const s = this.sub();
    if (s === null) {
      return [];
    }
    const items: TimelineItem[] = [];
    if (s.startedAt !== null) {
      items.push({ label: 'شروع اشتراک', at: formatDateJalali(s.startedAt) });
    }
    if (s.trialEndsAt !== null) {
      items.push({ label: 'پایان دوره آزمایشی', at: formatDateJalali(s.trialEndsAt) });
    }
    if (s.currentPeriodEnd !== null) {
      items.push({ label: 'پایان دوره جاری', at: formatDateJalali(s.currentPeriodEnd) });
    }
    if (s.suspendedAt !== null) {
      items.push({ label: 'تعلیق اشتراک', at: formatDateJalali(s.suspendedAt) });
    }
    if (s.canceledAt !== null) {
      items.push({ label: 'لغو اشتراک', at: formatDateJalali(s.canceledAt) });
    }
    return items;
  });

  orgId(): string {
    const v = this.route.snapshot.paramMap.get('id');
    return v === null ? '' : v;
  }

  status(status: string) {
    return subscriptionStatus(status);
  }

  dateLabel(value: string | null): string {
    return value === null ? '—' : formatDateJalali(value);
  }

  money(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : formatRial(value);
  }

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.sub.set(await this.api.getSubscription(this.orgId()));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async cancel(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    try {
      this.sub.set(await this.api.cancelSubscription(this.orgId()));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای لغو اشتراک');
    } finally {
      this.saving.set(false);
    }
  }

  async reactivate(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    try {
      this.sub.set(await this.api.reactivateSubscription(this.orgId()));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای فعال‌سازی');
    } finally {
      this.saving.set(false);
    }
  }

  async applyEvent(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    try {
      this.sub.set(await this.api.handleSubscriptionEvent({ organizationId: this.orgId(), event: this.event() }));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای اعمال رویداد');
    } finally {
      this.saving.set(false);
    }
  }

  goBack(): void {
    void this.router.navigate(['/subscriptions']);
  }
}
