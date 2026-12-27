import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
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
import { formatDateJalali } from '@jip/formatting';
import { KeifiApiService } from '../../core/keifi-api.service';
import type { RepairOrder, StoredFileMeta } from '../../core/keifi-api.service';

type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

const REPAIR_STATUS: Record<string, { label: string; variant: StatusVariant }> = {
  received: { label: 'پذیرش‌شده', variant: 'info' },
  in_progress: { label: 'در تعمیر', variant: 'warning' },
  ready: { label: 'آماده تحویل', variant: 'success' },
  delivered: { label: 'تحویل‌شده', variant: 'success' },
  cancelled: { label: 'لغوشده', variant: 'danger' },
};

const KIND_LABEL: Record<string, string> = {
  repair: 'تعمیر',
  custom: 'سفارش ساخت',
};

type RepairRow = {
  id: string;
  number: string;
  customerName: string;
  itemTitle: string;
  kindLabel: string;
  status: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  dateLabel: string;
};

/**
 * صفحه تعمیر/سفارش مشتری کیفی: ثبت سفارش تعمیر یا ساخت سفارشی
 * و گردش وضعیت (دریافت تا تحویل).
 */
@Component({
  selector: 'app-repairs',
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
        title="تعمیرات"
        subtitle="ثبت سفارش تعمیر یا ساخت و پیگیری وضعیت تا تحویل."
      >
        <jip-button variant="primary" (clicked)="scrollToForm()">سفارش جدید</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }

      <jip-card padding="lg" id="repair-form">
        <div class="section-head">
          <h2 class="section-title">سفارش جدید</h2>
        </div>
        <jip-form-row>
          <jip-select
            label="نوع"
            name="rkind"
            [options]="kindOptions"
            [value]="kind()"
            (valueChange)="kind.set($event)"
          ></jip-select>
          <jip-input label="عنوان" name="rtitle" placeholder="تعویض قفل زنجیر" [value]="title()" (valueChange)="title.set($event)"></jip-input>
          <jip-input
            label="مشتری"
            name="rcust"
            placeholder="customer-1"
            [value]="customer()"
            (valueChange)="customer.set($event)"
          ></jip-input>
        </jip-form-row>
        <jip-form-row>
          <jip-input
            label="وزن (گرم)"
            name="rweight"
            placeholder="5.2"
            inputmode="decimal"
            [value]="weight()"
            (valueChange)="weight.set($event)"
          ></jip-input>
          <jip-input
            label="عیار"
            name="rfin"
            placeholder="750"
            inputmode="numeric"
            [value]="fineness()"
            (valueChange)="fineness.set($event)"
          ></jip-input>
          <jip-input
            label="برآورد هزینه (ریال)"
            name="rcost"
            placeholder="800000"
            inputmode="decimal"
            [value]="cost()"
            (valueChange)="cost.set($event)"
          ></jip-input>
          <jip-button
            variant="primary"
            [disabled]="creating()"
            (clicked)="create(kind(), title(), customer(), weight(), fineness(), cost())"
          >
            {{ creating() ? 'در حال ثبت…' : 'ثبت سفارش' }}
          </jip-button>
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست سفارش‌ها</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری سفارش‌ها…"></jip-loading-state>
        } @else if (rows().length === 0) {
          <jip-empty-state
            title="سفارشی ثبت نشده است."
            description="از فرم بالا اولین سفارش تعمیر را ثبت کنید."
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="سفارشی ثبت نشده است.">
            <ng-template jipCell="number" let-o><span class="mono">{{ o.number }}</span></ng-template>
            <ng-template jipCell="customerName" let-o>{{ o.customerName }}</ng-template>
            <ng-template jipCell="itemTitle" let-o>{{ o.itemTitle }}</ng-template>
            <ng-template jipCell="status" let-o>
              <jip-badge [variant]="o.statusVariant" [label]="o.statusLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="dateLabel" let-o>{{ o.dateLabel }}</ng-template>
            <ng-template jipCell="actions" let-o>
              <div class="actions">
                <jip-button variant="secondary" size="sm" (clicked)="toggleTransition(o.id)">
                  {{ transitionId() === o.id ? 'بستن' : 'تغییر وضعیت' }}
                </jip-button>
                <jip-button variant="ghost" size="sm" (clicked)="togglePhotos(o.id)">
                  {{ expandedId() === o.id ? 'بستن جزئیات' : 'جزئیات' }}
                </jip-button>
              </div>
            </ng-template>
          </jip-table>

          @if (transitionOrder(); as o) {
            <div class="photos-panel">
              <div class="section-head">
                <h3 class="section-title">تغییر وضعیت سفارش {{ o.number }}</h3>
                <span class="muted">وضعیت فعلی: {{ o.statusLabel }}</span>
              </div>
              <div class="actions">
                <jip-select
                  label="وضعیت بعدی"
                  [name]="'rst-' + o.id"
                  [options]="transitionOptions"
                  [value]="transitionTo(o.id)"
                  (valueChange)="setTransition(o.id, $event)"
                ></jip-select>
                <jip-button variant="primary" size="sm" (clicked)="askTransition(o.id, transitionTo(o.id))">اعمال</jip-button>
              </div>
            </div>
          }

          @if (expandedRow(); as o) {
            <div class="photos-panel">
              <div class="section-head">
                <h3 class="section-title">جزئیات سفارش {{ o.number }}</h3>
                <jip-button variant="ghost" size="sm" (clicked)="closePhotos()">بستن جزئیات</jip-button>
              </div>
              <dl class="details">
                <div class="row">
                  <dt>مشتری</dt>
                  <dd class="mono">{{ o.customerName }}</dd>
                </div>
                <div class="row">
                  <dt>کالا</dt>
                  <dd>{{ o.itemTitle }}</dd>
                </div>
                <div class="row">
                  <dt>نوع</dt>
                  <dd>{{ o.kindLabel }}</dd>
                </div>
                <div class="row">
                  <dt>وضعیت</dt>
                  <dd>{{ o.statusLabel }}</dd>
                </div>
              </dl>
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
                (fileSelected)="onPhotoSelected(o.id, $event)"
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
export class RepairsComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'number', label: 'شماره' },
    { key: 'customerName', label: 'مشتری' },
    { key: 'itemTitle', label: 'کالا' },
    { key: 'status', label: 'وضعیت' },
    { key: 'dateLabel', label: 'تاریخ' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly kindOptions = [
    { value: 'repair', label: 'تعمیر' },
    { value: 'custom', label: 'سفارش ساخت' },
  ];
  readonly transitionOptions = [
    { value: 'received', label: 'پذیرش‌شده' },
    { value: 'in_progress', label: 'در تعمیر' },
    { value: 'ready', label: 'آماده تحویل' },
    { value: 'delivered', label: 'تحویل‌شده' },
    { value: 'cancelled', label: 'لغوشده' },
  ];
  readonly kind = signal('repair');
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
  readonly transitionId = signal<string | null>(null);
  readonly expandedId = signal<string | null>(null);
  readonly photos = signal<StoredFileMeta[]>([]);
  readonly photoUrls = signal<Record<string, string>>({});
  readonly photosLoading = signal(false);
  readonly uploading = signal(false);
  private readonly ownerType = 'order';

  readonly rows = computed<RepairRow[]>(() =>
    this.items().map((o) => {
      const meta = REPAIR_STATUS[o.status] ?? { label: o.status, variant: 'info' as StatusVariant };
      return {
        id: o.id,
        number: 'RP-' + o.id.slice(0, 6).toUpperCase(),
        customerName: o.customer_id,
        itemTitle: o.title,
        kindLabel: KIND_LABEL[o.kind] ?? o.kind,
        status: o.status,
        statusLabel: meta.label,
        statusVariant: meta.variant,
        dateLabel: this.date(o.createdAt),
      };
    }),
  );

  readonly transitionOrder = computed<RepairRow | null>(() => {
    const id = this.transitionId();
    if (id === null) return null;
    return this.rows().find((r) => r.id === id) ?? null;
  });

  readonly expandedRow = computed<RepairRow | null>(() => {
    const id = this.expandedId();
    if (id === null) return null;
    return this.rows().find((r) => r.id === id) ?? null;
  });

  date(raw: string | undefined): string {
    if (raw === undefined) return '—';
    try {
      return formatDateJalali(raw);
    } catch {
      return raw;
    }
  }

  scrollToForm(): void {
    if (typeof document !== 'undefined') {
      const form = document.getElementById('repair-form');
      if (form !== null) {
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  toggleTransition(id: string): void {
    this.transitionId.update((current) => (current === id ? null : id));
  }

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listRepairOrders());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطا در دریافت سفارش‌های تعمیر. لطفاً دوباره تلاش کنید.');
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
      this.title.set('');
      this.customer.set('');
      this.weight.set('');
      this.fineness.set('');
      this.cost.set('');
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

  closePhotos(): void {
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
      if (this.transitionId() === id) {
        this.transitionId.set(null);
      }
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تغییر وضعیت';
      this.error.set(message);
      this.toast.error(message);
    }
  }
}
