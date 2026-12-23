import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { KeifiApiService } from '../../core/keifi-api.service';
import { AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, FileUploadComponent, PageHeaderComponent, SpinnerComponent, ToastService } from '@jip/design-system-angular';
import type { RepairOrder, StoredFileMeta } from '../../core/keifi-api.service';

/**
 * صفحه تعمیر/سفارش مشتری کیفی: ثبت سفارش تعمیر یا ساخت سفارشی
 * و گردش وضعیت (دریافت تا تحویل).
 */
@Component({
  selector: 'app-repairs',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, FileUploadComponent, PageHeaderComponent, SpinnerComponent],
  template: `
  <section class="page">
    <jip-page-header title="تعمیر / سفارش مشتری" subtitle="ثبت سفارش تعمیر یا ساخت و پیگیری وضعیت تا تحویل."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>سفارش جدید</h3>
      <div class="form-row">
        <label>نوع
          <select #rkind>
            <option value="repair">تعمیر</option>
            <option value="custom">سفارش ساخت</option>
          </select>
        </label>
        <label>عنوان <input #rtitle placeholder="تعویض قفل زنجیر" /></label>
        <label>مشتری <input #rcust placeholder="customer-1" /></label>
      </div>
      <div class="form-row">
        <label>وزن (گرم) <input #rweight placeholder="5.2" inputmode="decimal" /></label>
        <label>عیار <input #rfin placeholder="750" inputmode="numeric" /></label>
        <label>برآورد هزینه (ریال) <input #rcost placeholder="800000" inputmode="decimal" /></label>
        <jip-button variant="primary" [disabled]="creating()" (clicked)="create(rkind.value, rtitle.value, rcust.value, rweight.value, rfin.value, rcost.value)">
          {{ creating() ? 'در حال ثبت…' : 'ثبت سفارش' }}
        </jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>فهرست سفارش‌ها</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="سفارشی ثبت نشده است."></jip-empty-state>
      } @else {
        <table class="tbl">
          <thead><tr><th>عنوان</th><th>نوع</th><th>مشتری</th><th>وضعیت</th><th>اقدام</th></tr></thead>
          <tbody>
            @for (o of items(); track o.id) {
              <tr>
                <td>{{ o.title }}</td>
                <td>{{ o.kind }}</td>
                <td>{{ o.customer_id }}</td>
                <td>{{ o.status }}</td>
                <td class="actions">
                  <label>وضعیت
                    <select #rst>
                      <option value="received">دریافت شد</option>
                      <option value="in_progress">در جریان</option>
                      <option value="ready">آماده</option>
                      <option value="delivered">تحویل شد</option>
                      <option value="cancelled">لغو</option>
                    </select>
                  </label>
                  <jip-button variant="secondary" (clicked)="askTransition(o.id, rst.value)">اعمال</jip-button>
                  <jip-button variant="secondary" (clicked)="togglePhotos(o.id)">{{ expandedId() === o.id ? 'بستن تصاویر' : 'تصاویر' }}</jip-button>
                </td>
              </tr>
              @if (expandedId() === o.id) {
                <tr class="photos-row">
                  <td colspan="5">
                    @if (photosLoading()) {
                      <div class="state-loading" aria-busy="true"><jip-spinner size="sm" label="در حال بارگذاری تصاویر…"></jip-spinner></div>
                    } @else if (photos().length === 0) {
                      <jip-empty-state title="هنوز تصویری ثبت نشده است."></jip-empty-state>
                    } @else {
                      <div class="gallery">
                        @for (ph of photos(); track ph.id) {
                          <figure>
                            @if (photoUrls()[ph.id] !== undefined) {
                              <img [src]="photoUrls()[ph.id]" [alt]="ph.fileName" loading="lazy" />
                            } @else {
                              <span class="muted">…</span>
                            }
                            <figcaption>{{ ph.fileName }}</figcaption>
                          </figure>
                        }
                      </div>
                    }
                    <jip-file-upload
                      label="تصویر جدید (PNG/JPEG تا ۱۰ مگابایت)"
                      accept="image/png,image/jpeg"
                      [maxSizeBytes]="10 * 1024 * 1024"
                      [uploading]="uploading()"
                      (fileSelected)="onPhotoSelected(o.id, $event)"
                    />
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      }
    </jip-card>
    <jip-confirm-dialog
      [open]="pendingCancel() !== null"
      title="لغو درخواست"
      message="این درخواست لغو شود؟ این عمل قطعی است."
      confirmText="تأیید لغو"
      cancelText="انصراف"
      [danger]="true"
      [loading]="confirmBusy()"
      (confirm)="doPendingCancel()"
      (cancel)="pendingCancel.set(null)"
    ></jip-confirm-dialog>
  </section>
  `,
  styles: `
    .photos-row td { background: var(--color-surface-sunken); }
    .gallery figure { margin: 0; display: grid; gap: var(--space-1); }
    .gallery img { inline-size: 100%; aspect-ratio: 1; object-fit: cover; border-radius: var(--radius-md); border: 1px solid var(--color-border); }
    .gallery figcaption { font-size: var(--font-size-xs); color: var(--color-on-surface-muted); word-break: break-all; }
  `,
  host: { dir: 'rtl' },
})
export class RepairsComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly toast = inject(ToastService);

  readonly items = signal<RepairOrder[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingCancel = signal<string | null>(null);
  readonly expandedId = signal<string | null>(null);
  readonly photos = signal<StoredFileMeta[]>([]);
  readonly photoUrls = signal<Record<string, string>>({});
  readonly photosLoading = signal(false);
  readonly uploading = signal(false);
  private readonly ownerType = 'order';

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listRepairOrders());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async create(kind: string, title: string, customerId: string, weight: string, fineness: string, cost: string): Promise<void> {
    const fin = Number(fineness);
    if (title.trim().length === 0 || customerId.trim().length === 0 || weight.trim().length === 0 || cost.trim().length === 0) {
      this.error.set('عنوان، مشتری، وزن و برآورد هزینه الزامی‌اند.');
      return;
    }
    if (Number.isInteger(fin) === false || fin < 1 || fin > 1000) {
      this.error.set('عیار باید عدد صحیح ۱ تا ۱۰۰۰ باشد.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createRepairOrder({
        kind,
        title: title.trim(),
        customer_id: customerId.trim(),
        weight_g: weight.trim(),
        fineness: fin,
        estimated_cost: cost.trim(),
      });
      this.toast.success('درخواست با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }

  togglePhotos(id: string): void {
    if (this.expandedId() === id) {
      this.closePhotos();
      return;
    }
    this.expandedId.set(id);
    void this.loadPhotos(id);
  }

  private closePhotos(): void {
    const urls = this.photoUrls();
    for (const key of Object.keys(urls)) {
      URL.revokeObjectURL(urls[key]);
    }
    this.photoUrls.set({});
    this.photos.set([]);
    this.expandedId.set(null);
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
      if (this.expandedId() === id) {
        this.photoUrls.set(entries);
      } else {
        for (const key of Object.keys(entries)) {
          URL.revokeObjectURL(entries[key]);
        }
      }
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای بارگذاری تصاویر');
      this.expandedId.set(null);
    } finally {
      this.photosLoading.set(false);
    }
  }

  async onPhotoSelected(id: string, file: File): Promise<void> {
    if (file === null || file === undefined) {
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
      await this.api.uploadOwnerFile(this.ownerType, id, file, true);
      this.toast.success('تصویر آپلود شد.');
      await this.loadPhotos(id);
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای آپلود تصویر');
    } finally {
      this.uploading.set(false);
    }
  }

  askTransition(id: string, to: string): void {
    if (to === 'cancelled') {
      this.error.set(null);
      this.pendingCancel.set(id);
      return;
    }
    void this.doTransition(id, to);
  }

  async doPendingCancel(): Promise<void> {
    const id = this.pendingCancel();
    if (id === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    try {
      await this.doTransition(id, 'cancelled');
      this.pendingCancel.set(null);
    } finally {
      this.confirmBusy.set(false);
    }
  }

  private async doTransition(id: string, to: string): Promise<void> {
    this.error.set(null);
    try {
      await this.api.transitionRepairOrder(id, to);
      this.toast.success(to === 'cancelled' ? 'درخواست لغو شد.' : 'وضعیت تغییر کرد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تغییر وضعیت';
      this.error.set(message);
      this.toast.error(message);
    }
  }
}
