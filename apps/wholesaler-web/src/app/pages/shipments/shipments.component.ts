import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { Shipment, StoredFileMeta } from '../../core/wholesaler-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, DialogComponent, EmptyStateComponent, FileUploadComponent, PageHeaderComponent, SpinnerComponent, ToastService, TableComponent, TableCellDirective, InputComponent, SelectComponent } from '@jip/design-system-angular';

/**
 * صفحه ارسال‌ها (دفتر فروشنده): ثبت محموله جزئی/کامل، تغییر وضعیت
 * و مرجوعی متصل به محموله. قیمت‌ها snapshot و سند اولیه immutable است.
 */
@Component({
  selector: 'app-shipments',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, DialogComponent, EmptyStateComponent, FileUploadComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent],
  template: `
  <section class="page">
    <jip-page-header title="ارسال‌ها" subtitle="ثبت محموله برای سفارش فروش، پیگیری ارسال جزئی و مرجوعی."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>ثبت محموله جدید</h3>
      <div class="form-row">
        <jip-input label="کد" name="scode" placeholder="SH-001" [value]="code()" (valueChange)="code.set($event)"></jip-input>
        <jip-input label="سازمان خریدار" name="sbuyer" placeholder="org-buyer" [value]="buyerOrganizationId()" (valueChange)="buyerOrganizationId.set($event)"></jip-input>
        <jip-input label="سفارش فروش" name="sso" placeholder="sales order id" [value]="salesOrderId()" (valueChange)="salesOrderId.set($event)"></jip-input>
        <jip-input label="سفارش خرید مبنا" name="spo" placeholder="purchase order id" [value]="sourcePurchaseOrderId()" (valueChange)="sourcePurchaseOrderId.set($event)"></jip-input>
      </div>
      <div class="form-row">
        <jip-input label="شناسه قلم" name="sline" placeholder="line id" [value]="lineId()" (valueChange)="lineId.set($event)"></jip-input>
        <jip-input label="SKU" name="ssku" placeholder="sku-1" [value]="lineSku()" (valueChange)="lineSku.set($event)"></jip-input>
        <jip-input label="مقدار سفارش" name="sord" placeholder="10" inputmode="decimal" [value]="orderedQty()" (valueChange)="orderedQty.set($event)"></jip-input>
        <jip-input label="مقدار ارسال" name="sshp" placeholder="4" inputmode="decimal" [value]="shippedQty()" (valueChange)="shippedQty.set($event)"></jip-input>
        <jip-input label="قیمت واحد (ریال)" name="sup" placeholder="100000" inputmode="numeric" [value]="unitPrice()" (valueChange)="unitPrice.set($event)"></jip-input>
        <jip-button variant="primary" (clicked)="createDraft()">ثبت محموله</jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>فهرست محموله‌ها</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="محموله‌ای ثبت نشده است."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="salesOrder" let-x><span class="mono">{{ x.salesOrderId }}</span></ng-template>
          <ng-template jipCell="status" let-x>{{ x.status }}</ng-template>
          <ng-template jipCell="actions" let-x>
            <div class="actions">
              <jip-select label="وضعیت" [name]="'ts' + x.id" [options]="statusOptions" [value]="rowStatus(x.id)" (valueChange)="setRowStatus(x.id, $event)"></jip-select>
              <jip-button variant="secondary" (clicked)="askTransition(x.id, rowStatus(x.id))">اعمال</jip-button>
              <jip-button variant="ghost" size="sm" (clicked)="openReturn(x.id)">مرجوعی</jip-button>
              <jip-button variant="secondary" (clicked)="togglePhotos(x.id)">{{ expandedId() === x.id ? 'بستن تصاویر' : 'تصاویر' }}</jip-button>
            </div>
          </ng-template>
        </jip-table>
        @if (expandedId(); as openId) {
          <div class="photos-panel">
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
              label="عکس اختلاف (PNG/JPEG تا ۱۰ مگابایت)"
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
      [open]="pendingStatus() !== null"
      title="تغییر وضعیت محموله"
      [message]="pendingStatus()?.to === 'disputed' ? 'برای این محموله مغایرت ثبت شود؟' : 'این محموله لغو شود؟ این عمل قطعی است.'"
      confirmText="تأیید"
      cancelText="انصراف"
      [danger]="true"
      [loading]="confirmBusy()"
      (confirm)="doPending()"
      (cancel)="pendingStatus.set(null)"
    ></jip-confirm-dialog>
    <jip-dialog dir="rtl" title="ثبت مرجوعی" [open]="returnOpen()" (close)="returnOpen.set(false)">
      <div class="modal-grid">
        <jip-input label="شناسه قلم" name="returnLine" placeholder="line id" [value]="returnLine()" (valueChange)="returnLine.set($event)"></jip-input>
        <jip-input label="مقدار" name="returnQty" placeholder="1" inputmode="decimal" [value]="returnQty()" (valueChange)="returnQty.set($event)"></jip-input>
        <jip-input label="دلیل مرجوعی" name="returnReason" placeholder="مغایرت کالا" [value]="returnReason()" (valueChange)="returnReason.set($event)"></jip-input>
      </div>
      <div class="modal-actions">
        <jip-button variant="secondary" (clicked)="returnOpen.set(false)">انصراف</jip-button>
        <jip-button variant="danger" [disabled]="returning()" (clicked)="doReturn()">{{ returning() ? 'در حال ثبت…' : 'ثبت مرجوعی' }}</jip-button>
      </div>
    </jip-dialog>
  </section>
  `,
  styles: `    .modal-field { display: grid; gap: var(--space-1); margin: 0; }
    .modal-actions { display: flex; gap: var(--space-2); justify-content: flex-end; margin-block-start: var(--space-4); }
    .modal-grid { display: grid; gap: var(--space-3); }
    .photos-panel { padding: var(--space-3); background: var(--color-surface-sunken); border-radius: var(--radius-md); display: grid; gap: var(--space-3); margin-block-start: var(--space-2); }
    .gallery figure { margin: 0; display: grid; gap: var(--space-1); }
    .gallery img { inline-size: 100%; aspect-ratio: 1; object-fit: cover; border-radius: var(--radius-md); border: 1px solid var(--color-border); }
    .gallery figcaption { font-size: var(--font-size-xs); color: var(--color-on-surface-muted); word-break: break-all; }
  `,
  host: { dir: 'rtl' },
})
export class ShipmentsComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly items = signal<Shipment[]>([]);
  readonly loading = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingStatus = signal<{ id: string; to: string } | null>(null);
  readonly returnOpen = signal(false);
  readonly returnId = signal<string | null>(null);
  readonly returnLine = signal('');
  readonly returnQty = signal('1');
  readonly returnReason = signal('مغایرت کالا');
  readonly returning = signal(false);
  readonly code = signal('');
  readonly buyerOrganizationId = signal('');
  readonly salesOrderId = signal('');
  readonly sourcePurchaseOrderId = signal('');
  readonly lineId = signal('');
  readonly lineSku = signal('');
  readonly orderedQty = signal('');
  readonly shippedQty = signal('');
  readonly unitPrice = signal('');
  readonly rowStatuses = signal<Record<string, string>>({});
  readonly statusOptions = [
    { value: 'shipped', label: 'ارسال شد' },
    { value: 'partially_delivered', label: 'تحویل جزئی' },
    { value: 'delivered', label: 'تحویل کامل' },
    { value: 'disputed', label: 'مغایرت' },
    { value: 'closed', label: 'بسته' },
    { value: 'cancelled', label: 'لغو' },
  ];
  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'salesOrder', label: 'سفارش فروش' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: 'اقدام' },
  ];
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
      this.items.set(await this.api.listShipments());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  rowStatus(id: string): string {
    return this.rowStatuses()[id] ?? 'shipped';
  }

  setRowStatus(id: string, status: string): void {
    this.rowStatuses.update((prev) => ({ ...prev, [id]: status }));
  }

  createDraft(): void {
    void this.create(
      this.code(),
      this.buyerOrganizationId(),
      this.salesOrderId(),
      this.sourcePurchaseOrderId(),
      this.lineId(),
      this.lineSku(),
      this.orderedQty(),
      this.shippedQty(),
      this.unitPrice(),
    );
  }

  async create(
    code: string,
    buyerOrganizationId: string,
    salesOrderId: string,
    sourcePurchaseOrderId: string,
    lineId: string,
    skuId: string,
    orderedQuantity: string,
    shippedQuantity: string,
    unitPriceRial: string,
  ): Promise<void> {
    const fields = [code, buyerOrganizationId, salesOrderId, sourcePurchaseOrderId, lineId, skuId, orderedQuantity, shippedQuantity, unitPriceRial];
    if (fields.some(function (f) { return f.trim().length === 0; })) {
      this.error.set('همه فیلدهای محموله الزامی‌اند.');
      this.toast.error('همه فیلدهای محموله الزامی‌اند.');
      return;
    }
    this.error.set(null);
    try {
      await this.api.createShipment({
        code: code.trim(),
        buyerOrganizationId: buyerOrganizationId.trim(),
        salesOrderId: salesOrderId.trim(),
        sourcePurchaseOrderId: sourcePurchaseOrderId.trim(),
        lines: [{
          lineId: lineId.trim(),
          skuId: skuId.trim(),
          orderedQuantity: orderedQuantity.trim(),
          shippedQuantity: shippedQuantity.trim(),
          unitPriceRial: unitPriceRial.trim(),
        }],
      });
      this.toast.success('محموله با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت محموله';
      this.error.set(message);
      this.toast.error(message);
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
        this.cdr.markForCheck();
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
      this.cdr.markForCheck();
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای آپلود تصویر');
    } finally {
      this.uploading.set(false);
    }
  }

  askTransition(id: string, to: string): void {
    if (to === 'disputed' || to === 'cancelled') {
      this.error.set(null);
      this.pendingStatus.set({ id, to });
      return;
    }
    void this.doTransition(id, to);
  }

  async doPending(): Promise<void> {
    const pending = this.pendingStatus();
    if (pending === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    try {
      await this.doTransition(pending.id, pending.to);
      this.pendingStatus.set(null);
    } finally {
      this.confirmBusy.set(false);
    }
  }

  private async doTransition(id: string, to: string): Promise<void> {
    this.error.set(null);
    try {
      await this.api.transitionShipment(id, to);
      this.toast.success('وضعیت محموله تغییر کرد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تغییر وضعیت';
      this.error.set(message);
      this.toast.error(message);
    }
  }

  openReturn(id: string): void {
    this.error.set(null);
    this.returnId.set(id);
    this.returnLine.set('');
    this.returnQty.set('1');
    this.returnReason.set('مغایرت کالا');
    this.returnOpen.set(true);
  }

  async doReturn(): Promise<void> {
    const id = this.returnId();
    const lineId = this.returnLine().trim();
    const qty = this.returnQty().trim();
    const reason = this.returnReason().trim();
    if (id === null || this.returning()) {
      return;
    }
    if (lineId.length === 0 || qty.length === 0 || reason.length === 0) {
      this.error.set('شناسه قلم، مقدار و دلیل مرجوعی الزامی‌اند.');
      return;
    }
    this.returning.set(true);
    this.error.set(null);
    try {
      await this.api.createShipmentReturn(id, {
        code: 'RET-' + Date.now().toString(36),
        lines: [{ lineId, quantity: qty }],
        reason,
      });
      this.toast.success('مرجوعی ثبت شد.');
      this.returnOpen.set(false);
      this.returnId.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای مرجوعی';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.returning.set(false);
    }
  }
}
