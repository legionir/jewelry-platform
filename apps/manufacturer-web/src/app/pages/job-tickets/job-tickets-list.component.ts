import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { formatDateJalali } from '@jip/formatting';
import { PageHeaderComponent, TableComponent, TableCellDirective, AlertComponent, SelectComponent, CardComponent, FormRowComponent, LoadingStateComponent } from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { JobTicket } from '../../core/production-api.service';
import { JOB_TICKET_STATUS_LABEL, jobTicketStatusVariant } from '../status-labels';

@Component({
  selector: 'app-job-tickets-list',
  standalone: true,
  imports: [PageHeaderComponent, CommonModule, RouterLink, TableComponent, TableCellDirective, AlertComponent, SelectComponent, CardComponent, FormRowComponent, LoadingStateComponent],
  templateUrl: './job-tickets-list.component.html',
})
export class JobTicketsListComponent {
  private readonly api = inject(ProductionApiService);

  readonly tickets = signal<JobTicket[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly statusFilter = signal('');
  readonly statusOptions = [
    { value: '', label: 'همه وضعیت‌ها' },
    ...Object.entries(JOB_TICKET_STATUS_LABEL).map(([value, label]) => ({ value, label })),
  ];

  readonly columns = [
    { key: 'code', label: 'کد' },
    { key: 'workOrderId', label: 'دستور کار' },
    { key: 'karigarId', label: 'استادکار' },
    { key: 'status', label: 'وضعیت' },
    { key: 'lines', label: 'خطوط مواد' },
    { key: 'createdAt', label: 'تاریخ ایجاد' },
    { key: 'details', label: 'جزئیات' },
  ];

  readonly rows = computed(() =>
    this.tickets().map((t) => ({
      id: t.id,
      code: t.code,
      workOrderId: t.workOrderId,
      karigarId: t.karigarId,
      status: JOB_TICKET_STATUS_LABEL[t.status],
      lines: String(t.lines.length),
      createdAt: formatDateJalali(t.createdAt),
    })),
  );

  statusLabel(status: string): string {
    return JOB_TICKET_STATUS_LABEL[status as keyof typeof JOB_TICKET_STATUS_LABEL] ?? status;
  }

  statusVariant(status: string): string {
    return jobTicketStatusVariant(status as JobTicket['status']);
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const status = (this.statusFilter() || undefined) as JobTicket['status'] | undefined;
      const page = await this.api.listJobTickets(status === undefined ? {} : { status });
      this.tickets.set(page.items);
    } catch {
      this.error.set('خطا در بارگذاری Job Ticketها');
    } finally {
      this.loading.set(false);
    }
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value);
    void this.load();
  }
}
