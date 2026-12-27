import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { formatFineness, formatWeight } from '@jip/formatting';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ConfirmDialogComponent,
  EmptyStateComponent,
  FileUploadComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  SelectComponent,
  TableCellDirective,
  TableComponent,
  ToastService,
} from '@jip/design-system-angular';
import { KeifiApiService } from '../../core/keifi-api.service';
import type { StoredFileMeta, Trade, TradeTemplate } from '../../core/keifi-api.service';

type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

const TRADE_STATUS: Record<string, { label: string; variant: StatusVariant }> = {
  draft: { label: 'پیش‌نویس', variant: 'info' },
  pending: { label: 'در انتظار تأیید', variant: 'warning' },
  submitted: { label: 'ثبت‌شده', variant: 'warning' },
  confirmed: { label: 'تأییدشده', variant: 'success' },
  in_progress: { label: 'در جریان', variant: 'info' },
  delivered: { label: 'تحویل‌شده', variant: 'success' },
  completed: { label: 'تکمیل‌شده', variant: 'success' },
  cancelled: { label: 'لغوشده', variant: 'danger' },
  disputed: { label: 'مورد اختلاف', variant: 'danger' },
};

type TradeRow = {
  id: string;
  code: string;
  templateName: string;
  title: string;
  weightLabel: string;
  finenessLabel: string;
  status: string;
  statusLabel: string;
  statusVariant: StatusVariant;
};

/**
 * صفحه معاملات کیفی: ثبت معامله با وزن/عیار اعلامی، تأیید دوطرفه و
 * ثبت/تأیید تحویل. اختلاف عیار/وزن در وضعیت مستقل ثبت می‌شود و توافق
 * بدون تحویل تأییدشده موجودی فیزیکی را تغییر نمی‌دهد.
 */
@Component({
  selector: 'app-trades',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    FileUploadComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SelectComponent,
    TableCellDirective,
    TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header
        [level]="1"
        title="معاملات"
        subtitle="ثبت معامله، تأیید طرف مقابل و تحویل وزن‌شده با عیار مشخص."
      >
        <jip-button variant="primary" (clicked)="scrollToForm()">معامله جدید</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }

      <jip-card padding="lg" id="trade-form">
        <div class="section-head">
          <h2 class="section-title">معاملهٔ جدید</h2>
        </div>
        <jip-form-row>
          <jip-select
            label="قالب"
            name="tsel"
            placeholder="انتخاب قالب"
            [options]="templateOptions()"
            [value]="templateId()"
            (valueChange)="templateId.set($event)"
          ></jip-select>
          <jip-input
            label="عنوان معامله"
            name="ttitle"
            placeholder="معامله امروز"
            [value]="title()"
            (valueChange)="title.set($event)"
          ></jip-input>
          <jip-input
            label="وزن (گرم)"
            name="tweight"
            placeholder="10.5"
            inputmode="decimal"
            [value]="weight()"
            (valueChange)="weight.set($event)"
          ></jip-input>
          <jip-input
            label="عیار"
            name="tfin"
            placeholder="750"
            inputmode="numeric"
            [value]="fineness()"
            (valueChange)="fineness.set($event)"
          ></jip-input>
          <jip-button variant="primary" [disabled]="creating()" (clicked)="create(templateId(), title(), weight(), fineness())">
            {{ creating() ? 'در حال ثبت…' : 'ثبت معامله' }}
          </jip-button>
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست معاملات</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری معاملات…"></jip-loading-state>
        } @else if (rows().length === 0) {
          <jip-empty-state
            title="معامله‌ای ثبت نشده است."
            description="از فرم بالا اولین معامله را ثبت کنید."
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="معامله‌ای ثبت نشده است.">
            <ng-template jipCell="code" let-t><span class="mono">{{ t.code }}</span></ng-template>
            <ng-template jipCell="templateName" let-t>{{ t.templateName }}</ng-template>
            <ng-template jipCell="weightLabel" let-t>{{ t.weightLabel }}</ng-template>
            <ng-template jipCell="finenessLabel" let-t>{{ t.finenessLabel }}</ng-template>
            <ng-template jipCell="status" let-t>
              <jip-badge [variant]="t.statusVariant" [label]="t.statusLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="actions" let-t>
              <div class="actions">
                @if (t.status === 'draft' || t.status === 'pending' || t.status === 'submitted') {
                  <jip-button variant="secondary" size="sm" (clicked)="pendingConfirm.set(t.id)">تأیید طرف مقابل</jip-button>
                }
                @if (t.status === 'confirmed' || t.status === 'in_progress') {
                  <jip-button variant="ghost" size="sm" (clicked)="selectForDelivery(t.id)">تحویل</jip-button>
                }
                <jip-button variant="ghost" size="sm" (clicked)="togglePhotos(t.id)">
                  {{ expandedId() === t.id ? 'بستن تصاویر' : 'تصاویر' }}
                </jip-button>
              </div>
            </ng-template>
          </jip-table>

          @if (expandedId(); as openId) {
            <div class="photos-panel">
              @if (photosLoading()) {
                <jip-loading-state label="در حال بارگذاری تصاویر…" size="sm"></jip-loading-state>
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

      @if (deliveryFor() !== null) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">ثبت تحویل برای معامله <span class="mono">{{ shortDeliveryFor() }}</span></h2>
            <jip-button variant="ghost" size="sm" (clicked)="deliveryFor.set(null)">بستن</jip-button>
          </div>
          <jip-form-row>
            <jip-input
              label="وزن تحویل (گرم)"
              name="dweight"
              placeholder="10.4"
              inputmode="decimal"
              [value]="deliveryWeight()"
              (valueChange)="deliveryWeight.set($event)"
            ></jip-input>
            <jip-input
              label="عیار تحویل"
              name="dfin"
              placeholder="750"
              inputmode="numeric"
              [value]="deliveryFineness()"
              (valueChange)="deliveryFineness.set($event)"
            ></jip-input>
            <jip-button variant="primary" (clicked)="askDeliver(deliveryWeight(), deliveryFineness())">ثبت تحویل</jip-button>
            <jip-input
              label="شناسه تحویل"
              name="did"
              placeholder="delivery id"
              [value]="deliveryId()"
              (valueChange)="deliveryId.set($event)"
            ></jip-input>
            <jip-button variant="secondary" (clicked)="askConfirmDelivery(deliveryId())">تأیید تحویل موجود</jip-button>
          </jip-form-row>
        </jip-card>
      }

      <jip-confirm-dialog
        [open]="pendingConfirm() !== null"
        title="تأیید معامله"
        message="این معامله تأیید شود؟ پس از تأیید، امکان بازگشت وجود ندارد."
        confirmText="تأیید طرف مقابل"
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
  host: { dir: 'rtl' },
})
export class TradesComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'templateName', label: 'قالب' },
    { key: 'title', label: 'عنوان' },
    { key: 'weightLabel', label: 'وزن' },
    { key: 'finenessLabel', label: 'عیار' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly templateId = signal('');
  readonly title = signal('');
  readonly weight = signal('');
  readonly fineness = signal('');
  readonly deliveryWeight = signal('');
  readonly deliveryFineness = signal('');
  readonly deliveryId = signal('');
  readonly templateOptions = computed(() =>
    this.templates().map((t) => ({ value: t.id, label: `${t.title} (${t.code})` })),
  );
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

  readonly rows = computed<TradeRow[]>(() => {
    const templateNames = new Map(this.templates().map((t) => [t.id, t.title]));
    return this.items().map((t) => {
      const meta = TRADE_STATUS[t.status] ?? { label: t.status, variant: 'info' as StatusVariant };
      return {
        id: t.id,
        code: this.shortId(t.id),
        templateName: templateNames.get(t.templateId) ?? t.templateId,
        title: t.title,
        weightLabel: this.formatWeightGram(t.declaredWeightG),
        finenessLabel: this.formatFinenessValue(t.declaredFineness),
        status: t.status,
        statusLabel: meta.label,
        statusVariant: meta.variant,
      };
    });
  });

  shortId(id: string): string {
    return 'KF-' + id.slice(0, 6).toUpperCase();
  }

  shortDeliveryFor(): string {
    const id = this.deliveryFor();
    return id === null ? '—' : this.shortId(id);
  }

  formatWeightGram(weightG: string): string {
    const value = Number(weightG);
    return Number.isFinite(value) ? formatWeight(value) : weightG;
  }

  formatFinenessValue(fineness: number): string {
    return formatFineness(fineness);
  }

  scrollToForm(): void {
    if (typeof document !== 'undefined') {
      const form = document.getElementById('trade-form');
      if (form !== null) {
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  ngOnInit(): void {
    void this.refresh();
    void this.loadTemplates();
  }

  async loadTemplates(): Promise<void> {
    try {
      const list = await this.api.listTemplates();
      this.templates.set(list);
      if (this.templateId() === '' && list.length > 0) {
        this.templateId.set(list[0].id);
      }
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
      this.error.set(err instanceof Error ? err.message : 'خطا در دریافت معاملات. لطفاً دوباره تلاش کنید.');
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
      this.title.set('');
      this.weight.set('');
      this.fineness.set('');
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
