import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BillingApiService } from '../../core/billing-api.service';
import type { Subscription } from '../../core/billing-api.service';

/** جزئیات اشتراک سازمان: لغو، فعال‌سازی مجدد و اعمال رویداد چرخه. */
@Component({
  selector: 'app-subscription-detail',
  standalone: true,
  template: '<section class=\'page\'><h2>جزئیات اشتراک</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (sub() === null) {<p class=\'muted\'>اشتراکی یافت نشد.</p>} @else {<div class=\'card\'><p>سازمان: <span class=\'mono\'>{{ sub()?.organizationId }}</span></p><p>وضعیت: <strong>{{ sub()?.status }}</strong></p><p>پایان دوره: {{ sub()?.currentPeriodEnd ?? \'—\' }}</p><div class=\'form-row\'><button type=\'button\' class=\'btn-outline\' [disabled]=\'saving()\' (click)=\'cancel()\'>لغو</button><button type=\'button\' class=\'btn-outline\' [disabled]=\'saving()\' (click)=\'reactivate()\'>فعال‌سازی مجدد</button></div></div><div class=\'card\'><h3>اعمال رویداد</h3><div class=\'form-row\'><label>رویداد<select [value]=\'event()\' (change)=\'event.set($any($event.target).value)\'><option value=\'PAYMENT_SUCCEEDED\'>PAYMENT_SUCCEEDED</option><option value=\'PAYMENT_FAILED\'>PAYMENT_FAILED</option><option value=\'TRIAL_ENDED\'>TRIAL_ENDED</option><option value=\'GRACE_ENDED\'>GRACE_ENDED</option><option value=\'PERIOD_RENEWED\'>PERIOD_RENEWED</option><option value=\'CANCEL_REQUESTED\'>CANCEL_REQUESTED</option><option value=\'REACTIVATE_REQUESTED\'>REACTIVATE_REQUESTED</option></select></label><button type=\'button\' class=\'btn-primary\' [disabled]=\'saving()\' (click)=\'applyEvent()\'>اعمال</button></div></div>}' + '</section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } '],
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