import { ChangeDetectorRef, Component, inject, signal, computed } from '@angular/core';
import { RouterModule, ActivatedRoute, RouterLink } from '@angular/router';
import { formatDateJalali, formatNumber } from '@jip/formatting';
import { BadgeComponent, ButtonComponent, AlertComponent, ToastService } from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { ProductionOrder, StoredFileMeta } from '../../core/production-api.service';
import { PRODUCTION_ORDER_STATUS_LABEL, productionOrderStatusVariant, PRODUCTION_PRIORITY_LABEL } from '../status-labels';

@Component({
  selector: 'app-production-order-detail',
  standalone: true,
  imports: [RouterModule, RouterLink, BadgeComponent, ButtonComponent, AlertComponent],
  templateUrl: './production-order-detail.component.html',
  styleUrls: ['./production-order-detail.component.scss'],
  host: { dir: 'rtl' },
})
export class ProductionOrderDetailComponent {
  private readonly api = inject(ProductionApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly ownerType = 'order';

  readonly order = signal<ProductionOrder | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly releasing = signal(false);
  readonly photos = signal<StoredFileMeta[]>([]);
  readonly photoUrls = signal<Record<string, string>>({});
  readonly photosLoading = signal(false);
  readonly uploading = signal(false);

  readonly statusLabel = computed(() => (this.order() ? PRODUCTION_ORDER_STATUS_LABEL[this.order()!.status] : ''));
  readonly statusVariant = computed(() => (this.order() ? productionOrderStatusVariant(this.order()!.status) : 'info'));
  readonly priorityLabel = computed(() => (this.order() ? PRODUCTION_PRIORITY_LABEL[this.order()!.priority] : ''));

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.loading.set(true);
    try {
      const loaded = await this.api.getProductionOrder(id);
      this.order.set(loaded);
      this.cdr.markForCheck();
      await this.loadPhotos(loaded.id);
    } catch {
      this.error.set('خطا در بارگذاری دستور تولید.');
    } finally {
      this.loading.set(false);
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

  async onPhotoSelected(input: HTMLInputElement): Promise<void> {
    const order = this.order();
    const file = input.files?.item(0) ?? null;
    input.value = '';
    if (order === null || file === null) {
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
    } catch {
      this.error.set('انتشار دستور تولید ناموفق بود.');
    } finally {
      this.releasing.set(false);
    }
  }

  protected readonly formatDateJalali = formatDateJalali;
  protected readonly formatNumber = formatNumber;
  protected readonly Number = Number;
}
