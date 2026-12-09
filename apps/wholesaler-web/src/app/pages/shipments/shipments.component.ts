import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { Shipment, StoredFileMeta } from '../../core/wholesaler-api.service';
import { ConfirmDialogComponent, DialogComponent, ToastService } from '@jip/design-system-angular';

/**
 * صفحه ارسال‌ها (دفتر فروشنده): ثبت محموله جزئی/کامل، تغییر وضعیت
 * و مرجوعی متصل به محموله. قیمت‌ها snapshot و سند اولیه immutable است.
 */
@Component({
  selector: 'app-shipments',
  standalone: true,
  imports: [ConfirmDialogComponent, DialogComponent],
  template: `
  <section class="page">
    <h2>ارسال‌ها</h2>
    <p class="page-desc">ثبت محموله برای سفارش فروش، پیگیری ارسال جزئی و مرجوعی.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>ثبت محموله جدید</h3>
      <div class="form-row">
        <label>کد <input #scode placeholder="SH-001" /></label>
        <label>سازمان خریدار <input #sbuyer placeholder="org-buyer" /></label>
        <label>سفارش فروش <input #sso placeholder="sales order id" /></label>
        <label>سفارش خرید مبنا <input #spo placeholder="purchase order id" /></label>
      </div>
      <div class="form-row">
        <label>شناسه قلم <input #sline placeholder="line id" /></label>
        <label>SKU <input #ssku placeholder="sku-1" /></label>
        <label>مقدار سفارش <input #sord placeholder="10" inputmode="decimal" /></label>
        <label>مقدار ارسال <input #sshp placeholder="4" inputmode="decimal" /></label>
        <label>قیمت واحد (ریال) <input #sup placeholder="100000" inputmode="numeric" /></label>
        <button type="button" class="btn-primary" (click)="create(scode.value, sbuyer.value, sso.value, spo.value, sline.value, ssku.value, sord.value, sshp.value, sup.value)">ثبت محموله</button>
      </div>
    </div>
    <div class="card">
      <h3>فهرست محموله‌ها</h3>
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">محموله‌ای ثبت نشده است.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>کد</th><th>سفارش فروش</th><th>وضعیت</th><th>اقدام</th></tr></thead>
          <tbody>
            @for (s of items(); track s.id) {
              <tr>
                <td>{{ s.code }}</td>
                <td class="mono">{{ s.salesOrderId }}</td>
                <td>{{ s.status }}</td>
                <td class="actions">
                  <label>وضعیت
                    <select #ts>
                      <option value="shipped">ارسال شد</option>
                      <option value="partially_delivered">تحویل جزئی</option>
                      <option value="delivered">تحویل کامل</option>
                      <option value="disputed">مغایرت</option>
                      <option value="closed">بسته</option>
                      <option value="cancelled">لغو</option>
                    </select>
                  </label>
                  <button type="button" class="btn-outline" (click)="askTransition(s.id, ts.value)">اعمال</button>
                  <button type="button" class="btn-link" (click)="openReturn(s.id)">مرجوعی</button>
                  <button type="button" class="btn-outline" (click)="togglePhotos(s.id)">{{ expandedId() === s.id ? 'بستن تصاویر' : 'تصاویر' }}</button>
                </td>
              </tr>
              @if (expandedId() === s.id) {
                <tr class="photos-row">
                  <td colspan="4">
                    @if (photosLoading()) {
                      <p class="muted">در حال بارگذاری تصاویر…</p>
                    } @else if (photos().length === 0) {
                      <p class="muted">هنوز تصویری ثبت نشده است.</p>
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
                    <div class="form-row">
                      <label>عکس اختلاف (PNG/JPEG تا ۱۰ مگابایت)
                        <input type="file" accept="image/png,image/jpeg" [attr.aria-label]="'انتخاب عکس اختلاف برای ' + s.code" (change)="onPhotoSelected(s.id, $any($event.target))" [disabled]="uploading()" />
                      </label>
                      @if (uploading()) {
                        <p class="muted">در حال آپلود…</p>
                      }
                    </div>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      }
    </div>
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
        <label class="modal-field">شناسه قلم
          <input [value]="returnLine()" (input)="returnLine.set($any($event.target).value)" placeholder="line id" />
        </label>
        <label class="modal-field">مقدار
          <input [value]="returnQty()" (input)="returnQty.set($any($event.target).value)" placeholder="1" inputmode="decimal" />
        </label>
        <label class="modal-field">دلیل مرجوعی
          <input [value]="returnReason()" (input)="returnReason.set($any($event.target).value)" placeholder="مغایرت کالا" />
        </label>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn-outline" (click)="returnOpen.set(false)">انصراف</button>
        <button type="button" class="btn-danger" [disabled]="returning()" (click)="doReturn()">{{ returning() ? 'در حال ثبت…' : 'ثبت مرجوعی' }}</button>
      </div>
    </jip-dialog>
  </section>
  `,
  styles: `
.page { display: grid; gap: 0.75rem; padding: 0.5rem 0; }
.page-desc { margin: 0; color: #555; }
.card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; }
.form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; }
label { display: grid; gap: 0.2rem; font-size: 0.85rem; }
input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }
.btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; }
.btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; }
.btn-link { background: none; border: none; color: #a33; cursor: pointer; }
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; }
.actions { display: flex; gap: 0.4rem; align-items: end; }
.modal-grid { display: grid; gap: 0.6rem; }
.modal-field { display: grid; gap: 0.3rem; font-size: 0.85rem; margin: 0; }
.modal-field input { padding: 0.4rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }
.modal-actions { display: flex; gap: 0.5rem; justify-content: flex-end; margin-block-start: 1rem; }
.btn-danger { background: #c0392b; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; }
.btn-danger:disabled { opacity: 0.6; cursor: not-allowed; }
.photos-row td { background: #fbf6ea; }
.gallery { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.5rem; }
.gallery figure { margin: 0; width: 120px; }
.gallery img { width: 120px; height: 120px; object-fit: cover; border-radius: 6px; border: 1px solid #e3d9c2; }
.gallery figcaption { font-size: 0.7rem; color: #777; word-break: break-all; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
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

  async onPhotoSelected(id: string, input: HTMLInputElement): Promise<void> {
    const file = input.files?.item(0) ?? null;
    input.value = '';
    if (file === null) {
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
