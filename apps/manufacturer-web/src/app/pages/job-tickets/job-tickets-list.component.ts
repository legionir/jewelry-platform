import { Component, inject, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDateJalali } from '@jip/formatting';
import {
  PageHeaderComponent,
  TableComponent,
  TableCellDirective,
  AlertComponent,
  SelectComponent,
  CardComponent,
  FormRowComponent,
  LoadingStateComponent,
  BadgeComponent,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { JobTicket } from '../../core/production-api.service';
import { JOB_TICKET_STATUS_LABEL, jobTicketStatusVariant } from '../status-labels';

@Component({
  selector: 'app-job-tickets-list',
  standalone: true,
  imports: [
    PageHeaderComponent,
    RouterLink,
    TableComponent,
    TableCellDirective,
    AlertComponent,
    SelectComponent,
    CardComponent,
    FormRowComponent,
    LoadingStateComponent,
    BadgeComponent,
  ],
  templateUrl: './job-tickets-list.component.html',
})
export class JobTicketsListComponent {
  private readonly api = inject(ProductionApiService);

  readonly tickets = signal<JobTicket[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly statusFilter = signal('');
  readonly statusOptions = [
    { value: '', label: 'همه' },
    ...Object.entries(JOB_TICKET_STATUS_LABEL).map(([value, label]) => ({ value, label })),
  ];

  readonly columns = [
    { key: 'code', label: 'کد' },
    { key: 'workOrderId', label: 'دستور کار' },
    { key: 'karigarId', label: 'استادکار' },
    { key: 'status', label: 'وضعیت' },
    { key: 'createdAt', label: 'تاریخ ایجاد' },
    { key: 'details', label: 'جزئیات' },
  ];

  readonly rows = computed(() =>
    this.tickets().map((t) => ({
      id: t.id,
      code: t.code,
      workOrderId: t.workOrderId,
      karigarId: t.karigarId,
      statusLabel: JOB_TICKET_STATUS_LABEL[t.status],
      statusVariant: jobTicketStatusVariant(t.status),
      createdAt: formatDateJalali(t.createdAt),
    })),
  );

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
      this.error.set('خطا در بارگذاری Job Ticketها. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value);
    void this.load();
  }
}
