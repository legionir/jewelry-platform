import { Component, computed, inject, signal } from '@angular/core';
import { BillingApiService } from '../../core/billing-api.service';
import type { Invoice, Subscription } from '../../core/billing-api.service';

/** گزارش صورتحساب سازمان: وضعیت اشتراک، جمع پرداخت‌ها و سررسیدها. */
@Component({
  selector: 'app-billing-reports',
  standalone: true,
  template: '<section class=\'page\'><h2>گزارش‌های صورتحساب</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '<div class=\'card\'><div class=\'form-row\'><label>شناسه سازمان<input placeholder=\'org-...\' [value]=\'orgId()\' (input)=\'orgId.set($any($event.target).value)\' /></label><button type=\'button\' class=\'btn-outline\' (click)=\'refresh()\'>نمایش</button></div></div>' + '<div class=\'card\'>@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else {<p>اشتراک: <strong>{{ subStatus() }}</strong></p><p>تعداد فاکتورها: {{ invoices().length }}</p><p>جمع پرداخت‌شده (ریال): {{ paidTotal() }}</p><p>سررسید گذشته: {{ overdueCount() }}</p>}</div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } '],
  host: { dir: 'rtl' },
})
export class BillingReportsComponent {
  private readonly api = inject(BillingApiService);

  readonly orgId = signal('');
  readonly sub = signal<Subscription | null>(null);
  readonly invoices = signal<Invoice[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly subStatus = computed(() => {
    const s = this.sub();
    return s === null ? '—' : s.status;
  });

  readonly paidTotal = computed(() => {
    let sum = 0;
    for (const inv of this.invoices()) {
      if (inv.status === 'paid') {
        sum = sum + inv.amountRial;
      }
    }
    return sum;
  });

  readonly overdueCount = computed(() => {
    let n = 0;
    for (const inv of this.invoices()) {
      if (inv.status === 'overdue') {
        n = n + 1;
      }
    }
    return n;
  });

  async refresh(): Promise<void> {
    if (this.orgId().trim().length === 0) {
      this.error.set('شناسه سازمان الزامی است.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const org = this.orgId().trim();
      this.sub.set(await this.api.getSubscription(org));
      this.invoices.set(await this.api.listInvoices(org));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }
}