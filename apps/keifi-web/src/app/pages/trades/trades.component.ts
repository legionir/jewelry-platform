import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { formatFineness, formatWeight } from '@jip/formatting';
import { AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, FileUploadComponent, PageHeaderComponent, SpinnerComponent, ToastService } from '@jip/design-system-angular';
import { KeifiApiService } from '../../core/keifi-api.service';
import type { StoredFileMeta, Trade, TradeTemplate } from '../../core/keifi-api.service';

const TRADE_STATUS_LABEL: Record<string, string> = {
  draft: 'پیش‌نویس',
  submitted: 'ثبت‌شده',
  confirmed: 'تأییدشده',
  in_progress: 'در جریان',
  delivered: 'تحویل‌شده',
  completed: 'تکمیل‌شده',
  cancelled: 'لغوشده',
  disputed: 'مورد اختلاف',
};

/**
 * صفحه معاملات کیفی: ثبت معامله با وزن/عیار اعلامی، تأیید دوطرفه و
 * ثبت/تأیید تحویل. اختلاف عیار/وزن در وضعیت مستقل ثبت می‌شود و توافق
 * بدون تحویل تأییدشده موجودی فیزیکی را تغییر نمی‌دهد.
 */
@Component({
  selector: 'app-trades',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, FileUploadComponent, PageHeaderComponent, SpinnerComponent],
  template: `
  <section class="page">
    <jip-page-header title="معاملات کیفی" subtitle="ثبت معامله، تأیید طرف مقابل و تحویل وزن‌شده با عیار مشخص."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>معامله جدید</h3>
      <div class="form-row">
        <label>قالب
          <select #tsel>
            @for (t of templates(); track t.id) {
              <option [value]="t.id">{{ t.title }} ({{ t.code }})</option>
            }
          </select>
        </label>
        <label>عنوان <input #ttitle placeholder="معامله امروز" /></label>
        <label>وزن اعلامی (گرم) <input #tweight placeholder="10.5" inputmode="decimal" /></label>
        <label>عیار (۱ تا ۱۰۰۰) <input #tfin placeholder="750" inputmode="numeric" /></label>
        <jip-button variant="primary" [disabled]="creating()" (clicked)="create(tsel.value, ttitle.value, tweight.value, tfin.value)">
          {{ creating() ? 'در حال ثبت…' : 'ثبت معامله' }}
        </jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>فهرست معاملات</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="معامله‌ای ثبت نشده است."></jip-empty-state>
      } @else {
        <table class="tbl">
          <thead><tr><th>عنوان</th><th>وزن (گرم)</th><th>عیار</th><th>وضعیت</th><th>اقدام</th></tr></thead>
          <tbody>
            @for (t of items(); track t.id) {
              <tr>
                <td>{{ t.title }}</td>
                <td>{{ formatWeightGram(t.declaredWeightG) }}</td>
                <td>{{ formatFinenessValue(t.declaredFineness) }}</td>
                <td>{{ tradeStatusFa(t.status) }}</td>
                <td class="actions">
                  <jip-button variant="secondary" (clicked)="pendingConfirm.set(t.id)">تأیید معامله</jip-button>
                  <jip-button variant="ghost" size="sm" (clicked)="selectForDelivery(t.id)">تحویل…</jip-button>
                  <jip-button variant="secondary" (clicked)="togglePhotos(t.id)">{{ expandedId() === t.id ? 'بستن تصاویر' : 'تصاویر' }}</jip-button>
                </td>
              </tr>
              @if (expandedId() === t.id) {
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
                      (fileSelected)="onPhotoSelected(t.id, $event)"
                    />
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      }
    </jip-card>
    @if (deliveryFor() !== null) {
      <jip-card>
        <h3>ثبت تحویل برای معامله <span class="mono">{{ shortDeliveryFor() }}</span></h3>
        <div class="form-row">
          <label>وزن تحویل (گرم) <input #dweight placeholder="10.4" inputmode="decimal" /></label>
          <label>عیار تحویل <input #dfin placeholder="750" inputmode="numeric" /></label>
          <jip-button variant="primary" (clicked)="askDeliver(dweight.value, dfin.value)">ثبت تحویل</jip-button>
          <jip-button variant="secondary" (clicked)="askConfirmDelivery(did.value)">تأیید تحویل موجود</jip-button>
          <label>شناسه تحویل <input #did placeholder="delivery id" /></label>
        </div>
      </jip-card>
    }
    <jip-confirm-dialog
      [open]="pendingConfirm() !== null"
      title="تأیید معامله"
      message="این معامله تأیید شود؟ پس از تأیید، امکان بازگشت وجود ندارد."
      confirmText="تأیید معامله"
      cancelText="انصراف"
      [danger]="false"
      [loading]="confirming()"
      (confirm)="doConfirm()"
      (cancel)="pendingConfirm.set(null)"
    ></jip-confirm-dialog>
    <jip-confirm-dialog
      [open]="pendingDelivery() !== null"
      title="ثبت تحویل"
      message="تحویل با وزن و عیار اعلامی ثبت شود؟ پس از ثبت، موجودی تغییر می‌کند."
      confirmText="ثبت تحویل"
      cancelText="انصراف"
      [danger]="false"
      [loading]="confirming()"
      (confirm)="doDeliver()"
      (cancel)="pendingDelivery.set(null)"
    ></jip-confirm-dialog>
    <jip-confirm-dialog
      [open]="pendingConfirmDelivery() !== null"
      title="تأیید تحویل"
      message="این تحویل تأیید شود؟"
      confirmText="تأیید تحویل"
      cancelText="انصراف"
      [danger]="false"
      [loading]="confirming()"
      (confirm)="doConfirmDelivery()"
      (cancel)="pendingConfirmDelivery.set(null)"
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
export class TradesComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly toast = inject(ToastService);

  readonly items = signal<Trade[]>([]);
  readonly templates = signal<TradeTemplate[]>([]);
  readonly deliveryFor = signal<string | null>(null);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly confirming = signal(false);
  readonly pendingConfirm = signal<string | null>(null);
  readonly pendingDelivery = signal<{ weight: string; fineness: number } | null>(null);
  readonly pendingConfirmDelivery = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly expandedId = signal<string | null>(null);
  readonly photos = signal<StoredFileMeta[]>([]);
  readonly photoUrls = signal<Record<string, string>>({});
  readonly photosLoading = signal(false);
  readonly uploading = signal(false);
  private readonly ownerType = 'order';

  shortId(id: string): string {
    return '#' + id.slice(0, 8);
  }

  shortDeliveryFor(): string {
    const id = this.deliveryFor();
    return id === null ? '—' : this.shortId(id);
  }

  tradeStatusFa(status: string): string {
    return TRADE_STATUS_LABEL[status] ?? status;
  }

  formatWeightGram(weightG: string): string {
    const value = Number(weightG);
    return Number.isFinite(value) ? formatWeight(value) : weightG;
  }

  formatFinenessValue(fineness: number): string {
    return formatFineness(fineness);
  }

  ngOnInit(): void {
    void this.refresh();
    void this.loadTemplates();
  }

  async loadTemplates(): Promise<void> {
    try {
      this.templates.set(await this.api.listTemplates());
    } catch {
      // بدون قالب، ثبت معامله ممکن نیست؛ خطا هنگام ثبت نمایش داده می‌شود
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

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listTrades());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async create(templateId: string, title: string, weight: string, fineness: string): Promise<void> {
    const fin = Number(fineness);
    if (templateId.length === 0 || title.trim().length === 0 || weight.trim().length === 0) {
      this.error.set('قالب، عنوان و وزن الزامی‌اند.');
      return;
    }
    if (Number.isInteger(fin) === false || fin < 1 || fin > 1000) {
      this.error.set('عیار باید عدد صحیح ۱ تا ۱۰۰۰ باشد.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createTrade({
        template_id: templateId,
        title: title.trim(),
        declared_weight_g: weight.trim(),
        declared_fineness: fin,
      });
      await this.refresh();
      this.toast.success('معامله ثبت شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }

  async doConfirm(): Promise<void> {
    const id = this.pendingConfirm();
    if (id === null || this.confirming()) {
      return;
    }
    this.confirming.set(true);
    this.error.set(null);
    try {
      await this.api.confirmTrade(id);
      this.toast.success('معامله تأیید شد.');
      this.pendingConfirm.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تأیید';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirming.set(false);
    }
  }

  selectForDelivery(id: string): void {
    this.deliveryFor.set(id);
  }

  askDeliver(weight: string, fineness: string): void {
    if (this.deliveryFor() === null) {
      return;
    }
    const fin = Number(fineness);
    if (weight.trim().length === 0 || Number.isInteger(fin) === false) {
      this.error.set('وزن و عیار تحویل معتبر نیست.');
      return;
    }
    this.error.set(null);
    this.pendingDelivery.set({ weight: weight.trim(), fineness: fin });
  }

  async doDeliver(): Promise<void> {
    const tradeId = this.deliveryFor();
    const pending = this.pendingDelivery();
    if (tradeId === null || pending === null || this.confirming()) {
      return;
    }
    this.confirming.set(true);
    this.error.set(null);
    try {
      await this.api.createDelivery(tradeId, { weight_g: pending.weight, fineness: pending.fineness });
      this.toast.success('تحویل ثبت شد.');
      this.pendingDelivery.set(null);
      this.deliveryFor.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تحویل';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirming.set(false);
    }
  }

  askConfirmDelivery(deliveryId: string): void {
    if (deliveryId.trim().length === 0) {
      return;
    }
    this.error.set(null);
    this.pendingConfirmDelivery.set(deliveryId.trim());
  }

  async doConfirmDelivery(): Promise<void> {
    const id = this.pendingConfirmDelivery();
    if (id === null || this.confirming()) {
      return;
    }
    this.confirming.set(true);
    this.error.set(null);
    try {
      await this.api.confirmDelivery(id);
      this.toast.success('تحویل تأیید شد.');
      this.pendingConfirmDelivery.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تأیید تحویل';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirming.set(false);
    }
  }
}
