import { Component, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { formatDateJalali } from '@jip/formatting';
import type { TableColumn } from '@jip/design-system-angular';
import {
  PageHeaderComponent,
  BadgeComponent,
  ButtonComponent,
  AlertComponent,
  InputComponent,
  SelectComponent,
  TableComponent,
  TableCellDirective,
  CardComponent,
  FormRowComponent,
  LoadingStateComponent,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { WorkOrder, WorkOrderOperation, KarigarProfile, OperationStatus } from '../../core/production-api.service';
import {
  WORK_ORDER_STATUS_LABEL,
  workOrderStatusVariant,
  OPERATION_STATUS_LABEL,
  operationStatusVariant as operationStatusBadgeVariant,
  OPERATION_TYPE_LABEL,
} from '../status-labels';

@Component({
  selector: 'app-work-order-detail',
  standalone: true,
  imports: [
    PageHeaderComponent,
    RouterLink,
    BadgeComponent,
    ButtonComponent,
    AlertComponent,
    InputComponent,
    SelectComponent,
    TableComponent,
    TableCellDirective,
    CardComponent,
    FormRowComponent,
    LoadingStateComponent,
  ],
  templateUrl: './work-order-detail.component.html',
})
export class WorkOrderDetailComponent {
  private readonly api = inject(ProductionApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly order = signal<WorkOrder | null>(null);
  readonly columns: TableColumn[] = [
    { key: 'operation', label: 'عملیات' },
    { key: 'time', label: 'زمان' },
    { key: 'status', label: 'وضعیت' },
    { key: 'karigar', label: 'استادکار' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly operationRows = computed(() => this.order()?.operations ?? []);
  readonly karigars = signal<KarigarProfile[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly working = signal(false);

  readonly assignKarigarId = signal('');
  readonly newTicketCode = signal('');

  readonly statusLabel = computed(() => (this.order() ? WORK_ORDER_STATUS_LABEL[this.order()!.status] : ''));
  readonly statusVariant = computed(() => (this.order() ? workOrderStatusVariant(this.order()!.status) : 'info'));

  readonly karigarOptions = computed(() =>
    this.karigars().map((k) => ({ value: k.id, label: `${k.code} — ${k.name}` })),
  );

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    void this.load(id);
  }

  async load(id: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [workOrder, karigarsPage] = await Promise.all([
        this.api.getWorkOrder(id),
        this.api.listKarigars({ active: true }),
      ]);
      this.order.set(workOrder);
      this.karigars.set(karigarsPage.items);
    } catch {
      this.error.set('خطا در بارگذاری دستور کار. لطفاً دوباره تلاش کنید.');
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

  operationLabel(op: WorkOrderOperation): string {
    return OPERATION_TYPE_LABEL[op.operationType] ?? op.operationType;
  }

  operationStatusLabel(status: string): string {
    return OPERATION_STATUS_LABEL[status as keyof typeof OPERATION_STATUS_LABEL] ?? status;
  }

  operationStatusVariant(status: string): 'info' | 'success' | 'warning' {
    return operationStatusBadgeVariant(status as OperationStatus);
  }

  karigarName(id: string | null): string {
    if (!id) return '—';
    const found = this.karigars().find((k) => k.id === id);
    return found ? found.name : id;
  }

  async release(): Promise<void> {
    await this.runAction(() => this.api.releaseWorkOrder(this.order()!.id));
  }

  async assign(sequence: number): Promise<void> {
    const karigarId = this.assignKarigarId();
    if (!karigarId) {
      this.error.set('لطفاً یک استادکار انتخاب کنید.');
      return;
    }
    await this.runAction(() => this.api.assignOperation(this.order()!.id, sequence, karigarId));
  }

  async start(sequence: number): Promise<void> {
    await this.runAction(() => this.api.changeOperationStatus(this.order()!.id, sequence, 'in_progress'));
  }

  async complete(sequence: number): Promise<void> {
    await this.runAction(() => this.api.changeOperationStatus(this.order()!.id, sequence, 'completed'));
  }

  async createTicket(): Promise<void> {
    const o = this.order();
    if (!o) return;
    const code = this.newTicketCode().trim();
    if (!code) {
      this.error.set('کد Job Ticket الزامی است.');
      return;
    }
    const karigarId = this.assignKarigarId();
    if (!karigarId) {
      this.error.set('برای دریافت Job Ticket باید ابتدا استادکار را انتخاب کنید.');
      return;
    }
    this.working.set(true);
    this.error.set(null);
    try {
      const ticket = await this.api.createJobTicket(o.id, code, karigarId);
      void this.router.navigate(['/job-tickets', ticket.id]);
    } catch {
      this.error.set('ایجاد Job Ticket ناموفق بود.');
    } finally {
      this.working.set(false);
    }
  }

  private async runAction(action: () => Promise<WorkOrder>): Promise<void> {
    const o = this.order();
    if (!o) return;
    this.working.set(true);
    this.error.set(null);
    try {
      this.order.set(await action());
    } catch {
      this.error.set('عملیات ناموفق بود.');
    } finally {
      this.working.set(false);
    }
  }

  protected readonly formatDateJalali = formatDateJalali;
}
