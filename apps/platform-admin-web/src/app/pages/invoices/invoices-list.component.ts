import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatRial } from '@jip/formatting';
import { AuthService } from '../../core/auth.service';
import { BillingApiService } from '../../core/billing-api.service';
import type { Invoice } from '../../core/billing-api.service';
import { invoiceStatus } from '../status-labels';

/** فهرست فاکتورهای سازمان + صدور، پرداخت و ابطال. */
@Component({
  selector: 'app-invoices-list',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './invoices-list.component.html',
  host: { dir: 'rtl' },
})
export class InvoicesListComponent implements OnInit {
  private readonly api = inject(BillingApiService);
  private readonly auth = inject(AuthService);

  readonly orgId = signal(this.auth.organizationId() ?? '');
  readonly subId = signal('');
  readonly amount = signal('');
  readonly columns: TableColumn[] = [
    { key: 'number', label: 'شماره' },
    { key: 'amount', label: 'مبلغ' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly invoices = signal<Invoice[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    if (this.orgId().trim().length > 0) {
      void this.refresh();
    }
  }

  formatAmount(amountRial: number): string {
    return formatRial(amountRial);
  }

  status(status: string) {
    return invoiceStatus(status);
  }

  canPay(inv: Invoice): boolean {
    return inv.status === 'issued' || inv.status === 'overdue';
  }

  canVoid(inv: Invoice): boolean {
    return inv.status === 'draft' || inv.status === 'issued' || inv.status === 'overdue';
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

  async voidInvoice(id: string): Promise<void> {
    this.error.set(null);
    try {
      await this.api.voidInvoice(id);
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ابطال');
    }
  }
}
