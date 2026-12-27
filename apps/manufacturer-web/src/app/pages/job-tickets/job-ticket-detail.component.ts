import { Component, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatDateJalali, formatNumber } from '@jip/formatting';
import type { TableColumn } from '@jip/design-system-angular';
import {
  PageHeaderComponent,
  BadgeComponent,
  ButtonComponent,
  AlertComponent,
  InputComponent,
  TableComponent,
  TableCellDirective,
  CardComponent,
  FormRowComponent,
  LoadingStateComponent,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { JobTicket } from '../../core/production-api.service';
import { JOB_TICKET_STATUS_LABEL, jobTicketStatusVariant } from '../status-labels';

@Component({
  selector: 'app-job-ticket-detail',
  standalone: true,
  imports: [
    PageHeaderComponent,
    RouterLink,
    BadgeComponent,
    ButtonComponent,
    AlertComponent,
    InputComponent,
    TableComponent,
    TableCellDirective,
    CardComponent,
    FormRowComponent,
    LoadingStateComponent,
  ],
  templateUrl: './job-ticket-detail.component.html',
})
export class JobTicketDetailComponent {
  private readonly api = inject(ProductionApiService);
  private readonly route = inject(ActivatedRoute);

  readonly ticket = signal<JobTicket | null>(null);
  readonly columns: TableColumn[] = [
    { key: 'description', label: 'شرح' },
    { key: 'issued', label: 'تحویل‌شده' },
    { key: 'returned', label: 'برگشتی' },
    { key: 'outstanding', label: 'باقی‌مانده' },
    { key: 'return', label: 'برگشت' },
  ];
  readonly lineRows = computed(() => this.ticket()?.lines ?? []);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly working = signal(false);

  readonly materialId = signal('');
  readonly issueQuantity = signal('');
  readonly returnQuantities = signal<Record<string, string>>({});
  readonly closeReason = signal('');

  readonly statusLabel = computed(() => (this.ticket() ? JOB_TICKET_STATUS_LABEL[this.ticket()!.status] : ''));
  readonly statusVariant = computed(() => (this.ticket() ? jobTicketStatusVariant(this.ticket()!.status) : 'info'));

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    void this.load(id);
  }

  async load(id: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.ticket.set(await this.api.getJobTicket(id));
    } catch {
      this.error.set('خطا در بارگذاری Job Ticket. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  retry(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      void this.load(id);
    }
  }

  returnQuantity(lineId: string): string {
    return this.returnQuantities()[lineId] ?? '';
  }

  setReturnQuantity(lineId: string, value: string): void {
    this.returnQuantities.update((prev) => ({ ...prev, [lineId]: value }));
  }

  async issue(): Promise<void> {
    const t = this.ticket();
    if (!t) return;
    if (!this.materialId().trim() || !this.issueQuantity().trim()) {
      this.error.set('شناسه ماده و مقدار الزامی هستند.');
      return;
    }
    this.working.set(true);
    this.error.set(null);
    try {
      this.ticket.set(
        await this.api.issueMaterial(t.id, {
          materialId: this.materialId().trim(),
          quantity: this.issueQuantity().trim(),
        }),
      );
      this.materialId.set('');
      this.issueQuantity.set('');
    } catch {
      this.error.set('تحویل ماده ناموفق بود.');
    } finally {
      this.working.set(false);
    }
  }

  async returnMaterial(lineId: string): Promise<void> {
    const t = this.ticket();
    if (!t) return;
    const quantity = this.returnQuantity(lineId).trim();
    if (!quantity) {
      this.error.set('مقدار برگشت الزامی است.');
      return;
    }
    this.working.set(true);
    this.error.set(null);
    try {
      this.ticket.set(await this.api.returnMaterial(t.id, lineId, quantity));
      this.returnQuantities.update((prev) => ({ ...prev, [lineId]: '' }));
    } catch {
      this.error.set('برگشت ماده ناموفق بود.');
    } finally {
      this.working.set(false);
    }
  }

  async close(): Promise<void> {
    const t = this.ticket();
    if (!t) return;
    this.working.set(true);
    this.error.set(null);
    try {
      this.ticket.set(await this.api.closeJobTicket(t.id, this.closeReason().trim() || null));
    } catch {
      this.error.set('بستن Job Ticket ناموفق بود.');
    } finally {
      this.working.set(false);
    }
  }

  outstanding(line: { issuedQuantity: string; returnedQuantity: string }): string {
    const issued = Number(line.issuedQuantity);
    const ret = Number(line.returnedQuantity);
    return formatNumber(issued - ret);
  }

  protected readonly formatDateJalali = formatDateJalali;
  protected readonly formatNumber = formatNumber;
  protected readonly Number = Number;
}
