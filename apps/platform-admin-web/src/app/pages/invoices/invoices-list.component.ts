import { Component, inject, signal } from '@angular/core';
import { formatRial } from '@jip/formatting';
import { BillingApiService } from '../../core/billing-api.service';
import type { Invoice } from '../../core/billing-api.service';

/** فهرست فاکتورهای سازمان + صدور، پرداخت و ابطال. */
@Component({
  selector: 'app-invoices-list',
  standalone: true,
  template: '<section class=\'page\'><h2>فاکتورها</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '<div class=\'card\'><div class=\'form-row\'><label>شناسه سازمان<input placeholder=\'org-...\' [value]=\'orgId()\' (input)=\'orgId.set($any($event.target).value)\' /></label><button type=\'button\' class=\'btn-outline\' (click)=\'refresh()\'>نمایش</button></div></div>' + '<div class=\'card\'><h3>صدور فاکتور</h3><div class=\'form-row\'><label>شناسه اشتراک<input [value]=\'subId()\' (input)=\'subId.set($any($event.target).value)\' /></label><label>مبلغ (ریال)<input inputmode=\'decimal\' [value]=\'amount()\' (input)=\'amount.set($any($event.target).value)\' /></label><button type=\'button\' class=\'btn-primary\' [disabled]=\'saving()\' (click)=\'issue()\'>صدور</button></div></div>' + '<div class=\'card\'>@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (invoices().length === 0) {<p class=\'muted\'>فاکتوری یافت نشد.</p>} @else {<table class=\'tbl\'><thead><tr><th>شماره</th><th>مبلغ</th><th>وضعیت</th><th></th></tr></thead><tbody>@for (inv of invoices(); track inv.id) {<tr><td class=\'mono\'>{{ inv.number }}</td><td>{{ formatAmount(inv.amountRial) }}</td><td>{{ inv.status }}</td><td><div class=\'form-row\'><button type=\'button\' class=\'btn-outline\' (click)=\'pay(inv.id)\'>پرداخت</button><button type=\'button\' class=\'btn-outline\' (click)=\'void(inv.id)\'>ابطال</button></div></td></tr>}</tbody></table>}</div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } '],
  host: { dir: 'rtl' },
})
export class InvoicesListComponent {
  private readonly api = inject(BillingApiService);

  readonly orgId = signal('');
  readonly subId = signal('');
  readonly amount = signal('');
  readonly invoices = signal<Invoice[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  formatAmount(amountRial: number): string {
    return formatRial(amountRial);
  }

  async refresh(): Promise<void> {
    if (this.orgId().trim().length === 0) {
      this.error.set('شناسه سازمان الزامی است.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      this.invoices.set(await this.api.listInvoices(this.orgId().trim()));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async issue(): Promise<void> {
    const amountRial = Number(this.amount());
    if (this.orgId().trim().length === 0) {
      this.error.set('شناسه سازمان الزامی است.');
      return;
    }
    if (this.subId().trim().length === 0) {
      this.error.set('شناسه اشتراک الزامی است.');
      return;
    }
    if (Number.isInteger(amountRial) === false) {
      this.error.set('مبلغ باید عدد صحیح باشد.');
      return;
    }
    if (amountRial < 0) {
      this.error.set('مبلغ نمی‌تواند منفی باشد.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.api.issueInvoice({ organizationId: this.orgId().trim(), subscriptionId: this.subId().trim(), amountRial: amountRial });
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای صدور فاکتور');
    } finally {
      this.saving.set(false);
    }
  }

  async pay(id: string): Promise<void> {
    this.error.set(null);
    try {
      await this.api.initiatePayment(id);
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای پرداخت');
    }
  }

  async void(id: string): Promise<void> {
    this.error.set(null);
    try {
      await this.api.voidInvoice(id);
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ابطال');
    }
  }
}