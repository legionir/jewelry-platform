import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { KeifiApiService } from '../../core/keifi-api.service';
import { ConfirmDialogComponent, ToastService } from '@jip/design-system-angular';
import type { RepairOrder, StoredFileMeta } from '../../core/keifi-api.service';

/**
 * صفحه تعمیر/سفارش مشتری کیفی: ثبت سفارش تعمیر یا ساخت سفارشی
 * و گردش وضعیت (دریافت تا تحویل).
 */
@Component({
  selector: 'app-repairs',
  standalone: true,
  imports: [ConfirmDialogComponent],
  template: `
  <section class="page">
    <h2>تعمیر / سفارش مشتری</h2>
    <p class="page-desc">ثبت سفارش تعمیر یا ساخت و پیگیری وضعیت تا تحویل.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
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
        <button type="button" class="btn-primary" [disabled]="creating()" (click)="create(rkind.value, rtitle.value, rcust.value, rweight.value, rfin.value, rcost.value)">
          {{ creating() ? 'در حال ثبت…' : 'ثبت سفارش' }}
        </button>
      </div>
    </div>
    <div class="card">
      <h3>فهرست سفارش‌ها</h3>
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">سفارشی ثبت نشده است.</p>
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
                  <button type="button" class="btn-outline" (click)="askTransition(o.id, rst.value)">اعمال</button>
                  <button type="button" class="btn-outline" (click)="togglePhotos(o.id)">{{ expandedId() === o.id ? 'بستن تصاویر' : 'تصاویر' }}</button>
                </td>
              </tr>
              @if (expandedId() === o.id) {
                <tr class="photos-row">
                  <td colspan="5">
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
                      <label>تصویر جدید (PNG/JPEG تا ۱۰ مگابایت)
                        <input type="file" accept="image/png,image/jpeg" [attr.aria-label]="'انتخاب تصویر برای ' + o.title" (change)="onPhotoSelected(o.id, $any($event.target))" [disabled]="uploading()" />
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
.page { display: grid; gap: 0.75rem; padding: 0.5rem 0; }
.page-desc { margin: 0; color: #555; }
.card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; }
.form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; }
label { display: grid; gap: 0.2rem; font-size: 0.85rem; }
input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }
.btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; }
.btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; }
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.actions { display: flex; gap: 0.4rem; align-items: end; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
.photos-row td { background: #fbf6ea; }
.gallery { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.5rem; }
.gallery figure { margin: 0; width: 120px; }
.gallery img { width: 120px; height: 120px; object-fit: cover; border-radius: 6px; border: 1px solid #e3d9c2; }
.gallery figcaption { font-size: 0.7rem; color: #777; word-break: break-all; }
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
