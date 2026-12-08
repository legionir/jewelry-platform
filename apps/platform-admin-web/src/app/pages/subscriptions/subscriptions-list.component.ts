import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { BillingApiService } from '../../core/billing-api.service';
import type { Subscription } from '../../core/billing-api.service';

/** یافتن اشتراک سازمان + ساخت اشتراک جدید. */
@Component({
  selector: 'app-subscriptions-list',
  standalone: true,
  template: '<section class=\'page\'><h2>اشتراک‌ها</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '<div class=\'card\'><h3>یافتن اشتراک سازمان</h3><div class=\'form-row\'><label>شناسه سازمان<input placeholder=\'org-...\' [value]=\'orgId()\' (input)=\'orgId.set($any($event.target).value)\' /></label><button type=\'button\' class=\'btn-outline\' (click)=\'lookup()\'>یافتن</button></div>' + '@if (sub() !== null) {<p>وضعیت: <strong>{{ sub()?.status }}</strong> — <button type=\'button\' class=\'btn-outline\' (click)=\'openDetail()\'>جزئیات</button></p>} @else if (lookedUp()) {<p class=\'muted\'>اشتراکی برای این سازمان یافت نشد.</p>}</div>' + '<div class=\'card\'><h3>ساخت اشتراک</h3><div class=\'form-row\'><label>شناسه سازمان<input [value]=\'newOrg()\' (input)=\'newOrg.set($any($event.target).value)\' /></label><label>شناسه پلن<input placeholder=\'uuid پلن\' [value]=\'newPlan()\' (input)=\'newPlan.set($any($event.target).value)\' /></label><label><input type=\'checkbox\' [checked]=\'trial()\' (change)=\'trial.set($any($event.target).checked)\' /> شروع آزمایشی</label><button type=\'button\' class=\'btn-primary\' [disabled]=\'saving()\' (click)=\'create()\'>ساخت</button></div></div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } '],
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