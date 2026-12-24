import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { RepairOrder, StoredFileMeta } from '../../core/retailer-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { ConfirmDialogComponent, FileUploadComponent, ToastService, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent } from '@jip/design-system-angular';

/** سفارش‌های ساخت خرده‌فروش. */
@Component({
  selector: 'app-custom-orders',
  standalone: true,
  imports: [ConfirmDialogComponent, FileUploadComponent, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent],
  template: `
  <section class="page">
    <jip-page-header title="سفارش‌های ساخت" subtitle="ثبت سفارش ساخت سفارشی مشتری و پیگیری تا تحویل."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>ثبت جدید</h3>
      <div class="form-row">
        <jip-input label="عنوان" name="rtitle" placeholder="شرح کار" [value]="title()" (valueChange)="title.set($event)"></jip-input>
        <jip-input label="مشتری" name="rcust" placeholder="customer-1" [value]="customer()" (valueChange)="customer.set($event)"></jip-input>
        <jip-input label="وزن (گرم)" name="rweight" placeholder="5.2" inputmode="decimal" [value]="weight()" (valueChange)="weight.set($event)"></jip-input>
        <jip-input label="عیار" name="rfin" placeholder="750" inputmode="numeric" [value]="fineness()" (valueChange)="fineness.set($event)"></jip-input>
        <jip-input label="برآورد هزینه (ریال)" name="rcost" placeholder="800000" inputmode="decimal" [value]="cost()" (valueChange)="cost.set($event)"></jip-input>
        <jip-button variant="primary" [disabled]="creating()" (clicked)="create(title(), customer(), weight(), fineness(), cost())">
          {{ creating() ? 'در حال ثبت…' : 'ثبت' }}
        </jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>فهرست</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="موردی ثبت نشده است."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="actions" let-o>
            <div class="actions">
              <jip-select label="وضعیت" [name]="'rst-' + o.id" [options]="transitionOptions" [value]="transitionTo(o.id)" (valueChange)="setTransition(o.id, $event)"></jip-select>
              <jip-button variant="secondary" (clicked)="askTransition(o.id, transitionTo(o.id))">اعمال</jip-button>
              <jip-button variant="secondary" (clicked)="togglePhotos(o.id)">{{ expandedId() === o.id ? 'بستن تصاویر' : 'تصاویر' }}</jip-button>
            </div>
          </ng-template>
        </jip-table>
        @if (expandedId(); as openId) {
          <div class="photos-panel">
            @if (photosLoading()) {
              <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری تصاویر…"></jip-spinner></div>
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
              (fileSelected)="onPhotoSelected(openId, $event)"
            />
          </div>
        }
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
  host: { dir: 'rtl' },
})
export class CustomOrdersComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);
  private readonly kind = 'custom';
  readonly columns: TableColumn[] = [
    { key: 'title', label: 'عنوان' },
    { key: 'customer', label: 'مشتری' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: 'اقدام' },
  ];
  readonly transitionOptions = [
    { value: 'received', label: 'دریافت شد' },
    { value: 'in_progress', label: 'در جریان' },
    { value: 'ready', label: 'آماده' },
    { value: 'delivered', label: 'تحویل شد' },
    { value: 'cancelled', label: 'لغو' },
  ];
  readonly title = signal('');
  readonly customer = signal('');
  readonly weight = signal('');
  readonly fineness = signal('');
  readonly cost = signal('');
  /** وضعیت انتخاب‌شده برای هر سفارش در جدول (پیش‌فرض: دریافت شد). */
  readonly transitionByOrder = signal<Record<string, string>>({});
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
  ngOnInit(): void { void this.refresh(); }
  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const all = await this.api.listRepairOrders();
      const kind = this.kind;
      this.items.set(all.filter(function (o) { return o.kind === kind; }));
    } catch (err) { this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری'); }
    finally { this.loading.set(false); }
  }
  async create(title: string, customerId: string, weight: string, fineness: string, cost: string): Promise<void> {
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
      await this.api.createRepairOrder({ kind: this.kind, title: title.trim(), customer_id: customerId.trim(), weight_g: weight.trim(), fineness: fin, estimated_cost: cost.trim() });
      this.toast.success('درخواست با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) { const message = err instanceof Error ? err.message : 'خطای ثبت'; this.error.set(message); this.toast.error(message); }
    finally { this.creating.set(false); }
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

  transitionTo(orderId: string): string {
    return this.transitionByOrder()[orderId] ?? 'received';
  }

  setTransition(orderId: string, to: string): void {
    this.transitionByOrder.update((m) => ({ ...m, [orderId]: to }));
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
    } catch (err) { const message = err instanceof Error ? err.message : 'خطای تغییر وضعیت'; this.error.set(message); this.toast.error(message); }
  }
}
