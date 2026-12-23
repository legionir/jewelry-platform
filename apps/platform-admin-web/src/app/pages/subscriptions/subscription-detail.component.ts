import { Component, inject, signal } from '@angular/core';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BillingApiService } from '../../core/billing-api.service';
import type { Subscription } from '../../core/billing-api.service';

/** جزئیات اشتراک سازمان: لغو، فعال‌سازی مجدد و اعمال رویداد چرخه. */
@Component({
  selector: 'app-subscription-detail',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent],
  template: `
  <section class="page"><jip-page-header title="جزئیات اشتراک"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (sub() === null) {<p class="muted">اشتراکی یافت نشد.</p>} @else {<jip-card><p>سازمان: <span class="mono">{{ sub()?.organizationId }}</span></p><p>وضعیت: <strong>{{ sub()?.status }}</strong></p><p>پایان دوره: {{ sub()?.currentPeriodEnd ?? '—' }}</p><div class="form-row"><jip-button variant="secondary" [disabled]='saving()' (clicked)='cancel()'>لغو</jip-button><jip-button variant="secondary" [disabled]='saving()' (clicked)='reactivate()'>فعال‌سازی مجدد</jip-button></div></jip-card><jip-card><h3>اعمال رویداد</h3><div class="form-row"><label>رویداد<select [value]='event()' (change)='event.set($any($event.target).value)'><option value='PAYMENT_SUCCEEDED'>PAYMENT_SUCCEEDED</option><option value='PAYMENT_FAILED'>PAYMENT_FAILED</option><option value='TRIAL_ENDED'>TRIAL_ENDED</option><option value='GRACE_ENDED'>GRACE_ENDED</option><option value='PERIOD_RENEWED'>PERIOD_RENEWED</option><option value='CANCEL_REQUESTED'>CANCEL_REQUESTED</option><option value='REACTIVATE_REQUESTED'>REACTIVATE_REQUESTED</option></select></label><jip-button variant="primary" [disabled]='saving()' (clicked)='applyEvent()'>اعمال</jip-button></div></jip-card>}</section>
  `,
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

  orgId(): string {
    const v = this.route.snapshot.paramMap.get('id');
    return v === null ? '' : v;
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