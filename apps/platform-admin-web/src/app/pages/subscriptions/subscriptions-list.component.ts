import { Component, inject, signal } from '@angular/core';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent } from '@jip/design-system-angular';
import { Router } from '@angular/router';
import { BillingApiService } from '../../core/billing-api.service';
import type { Subscription } from '../../core/billing-api.service';

/** یافتن اشتراک سازمان + ساخت اشتراک جدید. */
@Component({
  selector: 'app-subscriptions-list',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent],
  template: `
  <section class="page"><jip-page-header title="اشتراک‌ها"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}<jip-card><h3>یافتن اشتراک سازمان</h3><div class="form-row"><label>شناسه سازمان<input placeholder='org-...' [value]='orgId()' (input)='orgId.set($any($event.target).value)' /></label><jip-button variant="secondary" (clicked)='lookup()'>یافتن</jip-button></div>@if (sub() !== null) {<p>وضعیت: <strong>{{ sub()?.status }}</strong> — <jip-button variant="secondary" (clicked)='openDetail()'>جزئیات</jip-button></p>} @else if (lookedUp()) {<p class="muted">اشتراکی برای این سازمان یافت نشد.</p>}</jip-card><jip-card><h3>ساخت اشتراک</h3><div class="form-row"><label>شناسه سازمان<input [value]='newOrg()' (input)='newOrg.set($any($event.target).value)' /></label><label>شناسه پلن<input placeholder='uuid پلن' [value]='newPlan()' (input)='newPlan.set($any($event.target).value)' /></label><label><input type='checkbox' [checked]='trial()' (change)='trial.set($any($event.target).checked)' /> شروع آزمایشی</label><jip-button variant="primary" [disabled]='saving()' (clicked)='create()'>ساخت</jip-button></div></jip-card></section>
  `,
  host: { dir: 'rtl' },
})
export class SubscriptionsListComponent {
  private readonly api = inject(BillingApiService);
  private readonly router = inject(Router);

  readonly orgId = signal('');
  readonly newOrg = signal('');
  readonly newPlan = signal('');
  readonly trial = signal(false);
  readonly sub = signal<Subscription | null>(null);
  readonly lookedUp = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  openDetail(): void {
    void this.router.navigate(['/subscriptions', this.orgId().trim()]);
  }

  async lookup(): Promise<void> {
    if (this.orgId().trim().length === 0) {
      this.error.set('شناسه سازمان الزامی است.');
      return;
    }
    this.error.set(null);
    try {
      this.sub.set(await this.api.getSubscription(this.orgId().trim()));
      this.lookedUp.set(true);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    }
  }

  async create(): Promise<void> {
    if (this.newOrg().trim().length === 0) {
      this.error.set('شناسه سازمان الزامی است.');
      return;
    }
    if (this.newPlan().trim().length === 0) {
      this.error.set('شناسه پلن الزامی است.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.api.createSubscription(this.newOrg().trim(), this.newPlan().trim(), this.trial());
      void this.router.navigate(['/subscriptions', this.newOrg().trim()]);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ساخت اشتراک');
    } finally {
      this.saving.set(false);
    }
  }
}