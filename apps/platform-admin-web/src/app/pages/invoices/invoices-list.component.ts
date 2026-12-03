import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatDateJalali } from '@jip/formatting';
import { TableComponent } from '@jip/design-system-angular';
import { BadgeComponent } from '@jip/design-system-angular';
import { ButtonComponent } from '@jip/design-system-angular';
import { AlertComponent } from '@jip/design-system-angular';
import { BillingApiService, Invoice } from '../../../core/billing-api.service';

@Component({
  selector: 'app-invoices-list',
  standalone: true,
  imports: [CommonModule, RouterLink, TableComponent, BadgeComponent, ButtonComponent, AlertComponent],
  templateUrl: './invoices-list.component.html',
  styleUrl: './invoices-list.component.scss',
  host: { dir: 'rtl' },
})
export class InvoicesListComponent {
  private readonly api = inject(BillingApiService);

  readonly invoices = signal<Invoice[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly columns = [
    { key: 'number', label: 'شماره', align: 'start' as const },
    { key: 'amountRial', label: 'مبلغ (ریال)', align: 'end' as const },
    { key: 'status', label: 'وضعیت', align: 'center' as const },
    { key: 'dueAt', label: 'سررسید', align: 'center' as const },
    { key: 'paidAt', label: 'تاریخ پرداخت', align: 'center' as const },
    { key: 'actions', label: 'عملیات', align: 'center' as const },
  ];

  async ngOnInit(): Promise<void> {
    try {
      const data = await firstValueFrom(this.api.listInvoices('org-default'));
      this.invoices(data ?? []);
    } catch {
      this.error('خطا در بارگذاری لیست فاکتورها');
    } finally {
      this.loading(false);
    }
  }

  readonly tableRows = computed(() =>
    this.invoices().map((inv) => ({
      number: inv.number,
      amountRial: inv.amountRial,
      status: inv.status,
      dueAt: inv.dueAt ? formatDateJalali(inv.dueAt) : '—',
      paidAt: inv.paidAt ? formatDateJalali(inv.paidAt) : '—',
      actions: inv.id,
    }))
  );

  statusVariant(status: string): 'success' | 'warning' | 'danger' | 'info' {
    switch (status) {
      case 'paid': return 'success';
      case 'issued': return 'info';
      case 'overdue': return 'danger';
      case 'void': return 'danger';
      case 'draft': return 'info';
      default: return 'info';
    }
  }

  trackById = (_: number, item: Invoice): string => item.id;
}
