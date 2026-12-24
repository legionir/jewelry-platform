import { Component, inject, signal } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent } from '@jip/design-system-angular';
import { formatRial } from '@jip/formatting';
import { BillingApiService } from '../../core/billing-api.service';
import type { Invoice } from '../../core/billing-api.service';

/** فهرست فاکتورهای سازمان + صدور، پرداخت و ابطال. */
@Component({
  selector: 'app-invoices-list',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, InputComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective],
  template: `
  <section class="page"><jip-page-header title="فاکتورها"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}<jip-card><div class="form-row"><jip-input label="شناسه سازمان" name="orgId" placeholder="org-..." [value]="orgId()" (valueChange)="orgId.set($event)"></jip-input><jip-button variant="secondary" (clicked)='refresh()'>نمایش</jip-button></div></jip-card><jip-card><h3>صدور فاکتور</h3><div class="form-row"><jip-input label="شناسه اشتراک" name="subId" [value]="subId()" (valueChange)="subId.set($event)"></jip-input><jip-input label="مبلغ (ریال)" name="amount" inputmode="decimal" [value]="amount()" (valueChange)="amount.set($event)"></jip-input><jip-button variant="primary" [disabled]='saving()' (clicked)='issue()'>صدور</jip-button></div></jip-card><jip-card>@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (invoices().length === 0) {
        <jip-empty-state title="فاکتوری یافت نشد."></jip-empty-state>} @else {<jip-table [columns]="columns" [rows]="invoices()">
  <ng-template jipCell="number" let-inv><span class="mono">{{ inv.number }}</span></ng-template>
  <ng-template jipCell="amount" let-inv>{{ formatAmount(inv.amountRial) }}</ng-template>
  <ng-template jipCell="actions" let-inv><div class="form-row"><jip-button variant="secondary" (clicked)="pay(inv.id)">پرداخت</jip-button><jip-button variant="secondary" (clicked)="void(inv.id)">ابطال</jip-button></div></ng-template>
</jip-table>}</jip-card></section>
  `,
  host: { dir: 'rtl' },
})
export class InvoicesListComponent {
  private readonly api = inject(BillingApiService);

  readonly orgId = signal('');
  readonly subId = signal('');
  readonly amount = signal('');
  readonly columns: TableColumn[] = [
    { key: 'number', label: 'شماره' },
    { key: 'amount', label: 'مبلغ' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: '' },
  ];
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