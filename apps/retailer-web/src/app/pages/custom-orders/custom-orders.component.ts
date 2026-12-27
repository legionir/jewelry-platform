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
import { RetailerApiService } from '../../core/retailer-api.service';
import type { RepairOrder, StoredFileMeta } from '../../core/retailer-api.service';
import {
  CUSTOM_FILTER_OPTIONS,
  CUSTOM_STATUS_LABEL,
  customStatusVariant,
  nextTransitionOptions,
} from '../status-labels';
import type { StatusVariant } from '../status-labels';

type RepairRow = {
  id: string;
  number: string;
  customer: string;
  title: string;
  status: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  receivedAtLabel: string;
};

/** سفارش‌های ساخت خرده‌فروش. */
@Component({
  selector: 'app-custom-orders',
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
        title="سفارش ساخت"
        subtitle="ثبت سفارش ساخت سفارشی مشتری و پیگیری تا تحویل."
      >
        <jip-button variant="primary" (clicked)="scrollToForm()">ثبت جدید</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست سفارش‌ها</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        <jip-form-row>
          <jip-select
            label="وضعیت"
            name="rfilter"
            [options]="filterOptions"
            [value]="filterDraft()"
            (valueChange)="filterDraft.set($event)"
          ></jip-select>
          <jip-button variant="secondary" (clicked)="applyFilter()">اعمال فیلتر</jip-button>
        </jip-form-row>

        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری سفارش‌ها…"></jip-loading-state>
        } @else if (items().length === 0) {
          <jip-empty-state
            title="سفارش ساختی ثبت نشده است."
            actionLabel="ثبت سفارش جدید"
            (action)="scrollToForm()"
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="سفارشی با این وضعیت یافت نشد.">
            <ng-template jipCell="number" let-o><span class="mono">{{ o.number }}</span></ng-template>
            <ng-template jipCell="status" let-o>
              <jip-badge [variant]="o.statusVariant" [label]="o.statusLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="actions" let-o>
              <div class="op-actions">
                <jip-button variant="secondary" size="sm" [disabled]="o.status === 'delivered' || o.status === 'cancelled'" (clicked)="openTransition(o.id, o.status)">
                  تغییر وضعیت
                </jip-button>
                <jip-button variant="ghost" size="sm" (clicked)="togglePhotos(o.id)">
                  {{ expandedId() === o.id ? 'بستن' : 'جزئیات' }}
                </jip-button>
              </div>
            </ng-template>
          </jip-table>

          @if (transitionId(); as tid) {
            <div class="section-head">
              <h3>تغییر وضعیت سفارش {{ tid }}</h3>
              <jip-button variant="ghost" size="sm" (clicked)="transitionId.set(null)">بستن</jip-button>
            </div>
            @if (transitionOptions().length === 0) {
              <p class="muted">این سفارش در وضعیت پایانی است و تغییر وضعیت ندارد.</p>
            } @else {
              <jip-form-row>
                <jip-select
                  label="وضعیت جدید"
                  [name]="'rto-' + tid"
                  [options]="transitionOptions()"
                  [value]="transitionValue()"
                  (valueChange)="transitionValue.set($event)"
                ></jip-select>
                <jip-button variant="secondary" (clicked)="askTransition(tid, transitionValue())">اعمال</jip-button>
              </jip-form-row>
            }
          }

          @if (expandedId(); as openId) {
            <div class="photos-panel">
              @if (photosLoading()) {
                <jip-loading-state label="در حال بارگذاری تصاویر…"></jip-loading-state>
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
              ></jip-file-upload>
            </div>
          }
        }
      </jip-card>

      <jip-card padding="lg" id="custom-form">
        <div class="section-head">
          <h2 class="section-title">ثبت سفارش ساخت</h2>
        </div>
        <jip-form-row>
          <jip-input label="عنوان" name="rtitle" placeholder="شرح کار" [value]="title()" (valueChange)="title.set($event)"></jip-input>
          <jip-input label="مشتری" name="rcust" placeholder="customer-1" [value]="customer()" (valueChange)="customer.set($event)"></jip-input>
          <jip-input label="وزن (گرم)" name="rweight" placeholder="5.2" inputmode="decimal" [value]="weight()" (valueChange)="weight.set($event)"></jip-input>
          <jip-input label="عیار" name="rfin" placeholder="750" inputmode="numeric" [value]="fineness()" (valueChange)="fineness.set($event)"></jip-input>
          <jip-input label="برآورد هزینه (ریال)" name="rcost" placeholder="800000" inputmode="decimal" [value]="cost()" (valueChange)="cost.set($event)"></jip-input>
          <jip-button variant="primary" [disabled]="creating()" (clicked)="create(title(), customer(), weight(), fineness(), cost())">
            {{ creating() ? 'در حال ثبت…' : 'ثبت' }}
          </jip-button>
        </jip-form-row>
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
    { key: 'number', label: 'شماره' },
    { key: 'customer', label: 'مشتری' },
    { key: 'title', label: 'کالا' },
    { key: 'status', label: 'وضعیت' },
    { key: 'receivedAtLabel', label: 'تاریخ ثبت' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly filterOptions = CUSTOM_FILTER_OPTIONS;

  readonly title = signal('');
  readonly customer = signal('');
  readonly weight = signal('');
  readonly fineness = signal('');
  readonly cost = signal('');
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
  readonly filterDraft = signal('');
  readonly appliedFilter = signal('');
  readonly transitionId = signal<string | null>(null);
  readonly transitionValue = signal('');
  private readonly ownerType = 'order';

  readonly rows = computed<RepairRow[]>(() => {
    const filter = this.appliedFilter();
    return this.items()
      .filter((o) => filter.length === 0 || o.status === filter)
      .map((o) => ({
        id: o.id,
        number: '#' + o.id.slice(0, 8),
        customer: o.customerId ?? o.customer_id ?? '—',
        title: o.title,
        status: o.status,
        statusLabel: CUSTOM_STATUS_LABEL[o.status] ?? o.status,
        statusVariant: customStatusVariant(o.status),
        receivedAtLabel: this.dateLabel(o.createdAt),
      }));
  });

  readonly transitionOptions = computed(() => {
    const id = this.transitionId();
    if (id === null) return [];
    const order = this.items().find((o) => o.id === id);
    if (order === undefined) return [];
    return nextTransitionOptions(order.status, CUSTOM_STATUS_LABEL);
  });

  ngOnInit(): void {
    void this.refresh();
  }

  private dateLabel(raw: string | undefined): string {
    if (raw === undefined || raw.length === 0) return '—';
    try {
      return formatDateJalali(raw);
    } catch {
      return raw;
    }
  }

  scrollToForm(): void {
    if (typeof document !== 'undefined') {
      const form = document.getElementById('custom-form');
      if (form !== null) {
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  applyFilter(): void {
    this.appliedFilter.set(this.filterDraft());
  }

  openTransition(id: string, status: string): void {
    if (this.transitionId() === id) {
      this.transitionId.set(null);
      return;
    }
    const options = nextTransitionOptions(status, CUSTOM_STATUS_LABEL);
    this.transitionId.set(id);
    this.transitionValue.set(options.length > 0 ? options[0].value : '');
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const all = await this.api.listRepairOrders();
      const kind = this.kind;
      this.items.set(all.filter(function (o) { return o.kind === kind; }));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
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
      await this.api.createRepairOrder({
        kind: this.kind,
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
    if (to.length === 0) {
      this.toast.error('وضعیت جدید را انتخاب کنید.');
      return;
    }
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
      this.transitionId.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تغییر وضعیت';
      this.error.set(message);
      this.toast.error(message);
    }
  }
}
