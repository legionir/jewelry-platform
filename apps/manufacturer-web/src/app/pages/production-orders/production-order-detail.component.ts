import { ChangeDetectorRef, Component, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatDateJalali, formatNumber } from '@jip/formatting';
import {
  PageHeaderComponent,
  BadgeComponent,
  ButtonComponent,
  AlertComponent,
  FileUploadComponent,
  CardComponent,
  LoadingStateComponent,
  TableComponent,
  TableCellDirective,
  ConfirmDialogComponent,
  ToastService,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { ProductionOrder, StoredFileMeta, WorkOrder } from '../../core/production-api.service';
import {
  PRODUCTION_ORDER_STATUS_LABEL,
  productionOrderStatusVariant,
  PRODUCTION_PRIORITY_LABEL,
  WORK_ORDER_STATUS_LABEL,
  workOrderStatusVariant,
} from '../status-labels';

@Component({
  selector: 'app-production-order-detail',
  standalone: true,
  imports: [
    PageHeaderComponent,
    RouterLink,
    BadgeComponent,
    ButtonComponent,
    AlertComponent,
    FileUploadComponent,
    CardComponent,
    LoadingStateComponent,
    TableComponent,
    TableCellDirective,
    ConfirmDialogComponent,
  ],
  templateUrl: './production-order-detail.component.html',
  host: { dir: 'rtl' },
})
export class ProductionOrderDetailComponent {
  private readonly api = inject(ProductionApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly ownerType = 'order';

  readonly order = signal<ProductionOrder | null>(null);
  readonly workOrders = signal<WorkOrder[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly releasing = signal(false);
  readonly cancelling = signal(false);
  readonly cancelOpen = signal(false);
  readonly photos = signal<StoredFileMeta[]>([]);
  readonly photoUrls = signal<Record<string, string>>({});
  readonly photosLoading = signal(false);
  readonly uploading = signal(false);

  readonly workOrderColumns = [
    { key: 'code', label: 'کد' },
    { key: 'status', label: 'وضعیت' },
    { key: 'progress', label: 'پیشرفت' },
    { key: 'actions', label: 'عملیات' },
  ];

  readonly statusLabel = computed(() => (this.order() ? PRODUCTION_ORDER_STATUS_LABEL[this.order()!.status] : ''));
  readonly statusVariant = computed(() => (this.order() ? productionOrderStatusVariant(this.order()!.status) : 'info'));
  readonly priorityLabel = computed(() => (this.order() ? PRODUCTION_PRIORITY_LABEL[this.order()!.priority] : ''));

  readonly workOrderRows = computed(() =>
    this.workOrders().map((w) => {
      const done = w.operations.filter((op) => op.status === 'completed').length;
      return {
        id: w.id,
        code: w.code,
        statusLabel: WORK_ORDER_STATUS_LABEL[w.status],
        statusVariant: workOrderStatusVariant(w.status),
        progress: `${formatNumber(done)} از ${formatNumber(w.operations.length)}`,
      };
    }),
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
      const [loaded, workOrders] = await Promise.all([
        this.api.getProductionOrder(id),
        this.api.listWorkOrders({ productionOrderId: id }),
      ]);
      this.order.set(loaded);
      this.workOrders.set(workOrders.items);
      this.cdr.markForCheck();
      await this.loadPhotos(loaded.id);
    } catch {
      this.error.set('خطا در بارگذاری دستور تولید. لطفاً دوباره تلاش کنید.');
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

  private async loadPhotos(id: string): Promise<void> {
    this.photosLoading.set(true);
    try {
      const files = await this.api.listOwnerFiles(this.ownerType, id);
      this.photos.set(files);
      const entries: Record<string, string> = {};
      for (const item of files) {
        try {
          entries[item.id] = await this.api.fetchPrivateFileObjectUrl(item.id);
        } catch {
          // تک‌عکس ناموفق؛ بقیه نمایش داده می‌شوند
        }
      }
      this.photoUrls.set(entries);
      this.cdr.markForCheck();
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای بارگذاری تصاویر');
    } finally {
      this.photosLoading.set(false);
    }
  }

  async onPhotoSelected(file: File): Promise<void> {
    const order = this.order();
    if (order === null || file === null || file === undefined) {
      return;
    }
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      this.toast.error('فقط تصویر PNG یا JPEG مجاز است.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.toast.error('حجم تصویر نباید بیش از ۱۰ مگابایت باشد.');
      return;
    }
    this.uploading.set(true);
    try {
      await this.api.uploadOwnerFile(this.ownerType, order.id, file, true);
      this.toast.success('تصویر آپلود شد.');
      await this.loadPhotos(order.id);
      this.cdr.markForCheck();
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای آپلود تصویر');
    } finally {
      this.uploading.set(false);
    }
  }

  async release(): Promise<void> {
    const o = this.order();
    if (!o) return;
    this.releasing.set(true);
    this.error.set(null);
    try {
      this.order.set(await this.api.releaseProductionOrder(o.id));
      this.toast.success('دستور تولید منتشر شد.');
    } catch {
      this.error.set('انتشار دستور تولید ناموفق بود.');
    } finally {
      this.releasing.set(false);
    }
  }

  async cancelOrder(): Promise<void> {
    const o = this.order();
    if (!o || this.cancelling()) return;
    this.cancelling.set(true);
    this.error.set(null);
    try {
      this.order.set(await this.api.updateProductionOrderStatus(o.id, 'cancelled'));
      this.toast.success('دستور تولید لغو شد.');
      this.cancelOpen.set(false);
    } catch {
      this.error.set('لغو دستور تولید ناموفق بود.');
    } finally {
      this.cancelling.set(false);
    }
  }

  sizeLabel(bytes: number): string {
    return formatNumber(bytes) + ' بایت';
  }

  protected readonly formatDateJalali = formatDateJalali;
  protected readonly formatNumber = formatNumber;
  protected readonly Number = Number;
}
