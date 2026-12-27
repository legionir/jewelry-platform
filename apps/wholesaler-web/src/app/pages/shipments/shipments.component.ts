import { ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, ConfirmDialogComponent,
  DialogComponent, EmptyStateComponent, FileUploadComponent, FormRowComponent, InputComponent,
  LoadingStateComponent, PageHeaderComponent, SelectComponent, TableCellDirective, TableComponent, ToastService,
} from '@jip/design-system-angular';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { SalesOrder, Shipment, ShipmentLine, StoredFileMeta } from '../../core/wholesaler-api.service';
import { dateLabel as faDateLabel, digits as faDigits, formatQty as faFormatQty, lineTotal, money as faMoney, sumLinesLabel } from '../format-helpers';
import type { PricedLine } from '../format-helpers';
import { SHIPMENT_ALLOWED_NEXT, SHIPMENT_STATUS_LABEL, nextOptionsFor, shipmentStatusVariant } from '../status-labels';
import type { StatusVariant } from '../status-labels';

interface PendingTransition { id: string; to: string; reason: string; }
type ShipmentRow = { id: string; code: string; salesOrderCode: string; itemsLabel: string; statusLabel: string; statusVariant: StatusVariant; status: string; dateLabel: string };
type ShipmentLineRow = { sku: string; orderedLabel: string; shippedLabel: string; unitLabel: string; totalLabel: string };

/** صفحه محموله‌های بنکدار: ثبت محموله، گردش وضعیت، مرجوعی و تصاویر اختلاف. */
@Component({
  selector: 'app-shipments',
  standalone: true,
  imports: [
    AlertComponent, BadgeComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, DialogComponent,
    EmptyStateComponent, FileUploadComponent, FormRowComponent, InputComponent, LoadingStateComponent,
    PageHeaderComponent, SelectComponent, TableCellDirective, TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header [level]="1" title="محموله‌ها" subtitle="ثبت محموله برای سفارش فروش، پیگیری ارسال جزئی و مرجوعی.">
        <jip-button variant="primary" (clicked)="scrollToForm()">ثبت محموله جدید</jip-button>
      </jip-page-header>
      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }
      <jip-card padding="lg" id="new-shipment-form">
        <div class="section-head">
          <h2 class="section-title">ثبت محموله جدید</h2>
          <span class="muted">{{ digits(lines().length) }} قلم</span>
        </div>
        <jip-form-row>
          <jip-input label="کد محموله" name="shCode" placeholder="SH-001" [value]="code()" (valueChange)="code.set($event)"></jip-input>
          <jip-select label="سفارش فروش" name="shSalesOrder" [options]="salesOrderOptions()" [value]="salesOrderId()" (valueChange)="pickSalesOrder($event)"></jip-select>
          <jip-input label="سازمان خریدار" name="shBuyer" placeholder="org-buyer" [value]="buyerOrganizationId()" (valueChange)="buyerOrganizationId.set($event)"></jip-input>
          <jip-input label="سفارش خرید مبنا" name="shSourcePo" placeholder="purchase order id" [value]="sourcePurchaseOrderId()" (valueChange)="sourcePurchaseOrderId.set($event)"></jip-input>
        </jip-form-row>
        <div class="section-head"><h3 class="section-title">شرح اقلام</h3></div>
        <jip-form-row>
          <jip-input label="شناسه قلم" name="shLine" placeholder="line id" [value]="lineId()" (valueChange)="lineId.set($event)"></jip-input>
          <jip-input label="SKU" name="shSku" placeholder="sku-1" [value]="lineSku()" (valueChange)="lineSku.set($event)"></jip-input>
          <jip-input label="مقدار سفارش" name="shOrdered" placeholder="10" inputmode="decimal" [value]="lineOrdered()" (valueChange)="lineOrdered.set($event)"></jip-input>
          <jip-input label="مقدار ارسال" name="shShipped" placeholder="4" inputmode="decimal" [value]="lineShipped()" (valueChange)="lineShipped.set($event)"></jip-input>
          <jip-input label="قیمت واحد (ریال)" name="shPrice" placeholder="100000" inputmode="numeric" [value]="linePrice()" (valueChange)="linePrice.set($event)"></jip-input>
          <jip-button variant="secondary" (clicked)="addLineDraft()">افزودن قلم</jip-button>
        </jip-form-row>
        @if (lines().length > 0) {
          <ul class="lines">
            @for (l of lines(); track $index) {
              <li>
                <span class="mono">{{ l.lineId }}</span> — <span class="mono">{{ l.skuId }}</span> — {{ formatQty(l.shippedQuantity) }} از {{ formatQty(l.orderedQuantity) }} × {{ money(l.unitPriceRial) }}
                <jip-button variant="ghost" size="sm" (clicked)="removeLine($index)">حذف</jip-button>
              </li>
            }
          </ul>
        }
        <jip-form-row>
          <jip-input label="مبلغ (ریال)" name="shTotal" [readonly]="true" [value]="draftTotal()"></jip-input>
        </jip-form-row>
        <jip-button variant="primary" [disabled]="creating()" (clicked)="create()">{{ creating() ? 'در حال ثبت…' : 'ثبت محموله' }}</jip-button>
      </jip-card>
      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست محموله‌ها</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری محموله‌ها…"></jip-loading-state>
        } @else if (rows().length === 0) {
          <jip-empty-state title="محموله‌ای ثبت نشده است." description="از فرم بالا اولین محموله را ثبت کنید." actionLabel="ثبت محموله جدید" (action)="scrollToForm()"></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="محموله‌ای ثبت نشده است.">
            <ng-template jipCell="code" let-x><span class="mono">{{ x.code }}</span></ng-template>
            <ng-template jipCell="salesOrderCode" let-x><span class="mono muted">{{ x.salesOrderCode }}</span></ng-template>
            <ng-template jipCell="status" let-x><jip-badge [variant]="x.statusVariant" [label]="x.statusLabel"></jip-badge></ng-template>
            <ng-template jipCell="actions" let-x>
              <div class="actions">
                @if (x.status === 'draft') {
                  <jip-button variant="secondary" size="sm" (clicked)="askTransition(x.id, 'shipped')">ارسال</jip-button>
                }
                <jip-button variant="ghost" size="sm" (clicked)="toggleDetails(x.id)">{{ selectedId() === x.id ? 'بستن' : 'جزئیات' }}</jip-button>
                @if (x.status !== 'draft' && x.status !== 'cancelled') {
                  <jip-button variant="ghost" size="sm" (clicked)="openReturn(x.id)">مرجوعی</jip-button>
                }
              </div>
            </ng-template>
          </jip-table>
        }
      </jip-card>
      @if (selected(); as x) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات محموله <span class="mono">{{ x.code }}</span></h2>
            <jip-button variant="ghost" size="sm" (clicked)="closeDetails()">بستن</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>کد</dt><dd class="mono">{{ x.code }}</dd></div>
            <div class="row"><dt>سفارش فروش</dt><dd class="mono">{{ salesOrderCode(x.salesOrderId) }}</dd></div>
            <div class="row"><dt>وضعیت</dt><dd><jip-badge [variant]="statusVariant(x.status)" [label]="statusLabel(x.status)"></jip-badge></dd></div>
            <div class="row"><dt>مبلغ</dt><dd>{{ shipmentAmount(x) }}</dd></div>
            <div class="row"><dt>تاریخ</dt><dd>{{ dateLabel(x.createdAt) }}</dd></div>
          </dl>
          <div class="section-head"><h3 class="section-title">تغییر وضعیت</h3></div>
          @if (statusOptions().length > 0) {
            <jip-form-row>
              <jip-select label="وضعیت" [name]="'shStatus-' + x.id" [options]="statusOptions()" [value]="rowStatus(x.id)" (valueChange)="setRowStatus(x.id, $event)"></jip-select>
              <jip-button variant="secondary" (clicked)="askTransition(x.id, rowStatus(x.id))">اعمال</jip-button>
            </jip-form-row>
            @if (needsReason()) {
              <jip-form-row>
                <jip-input label="دلیل مرجوعی/لغو" name="shReason" placeholder="دلیل را وارد کنید" [value]="transitionReason()" (valueChange)="transitionReason.set($event)"></jip-input>
              </jip-form-row>
            }
          } @else {
            <p class="muted">برای این وضعیت انتقال بعدی تعریف نشده است.</p>
          }
          <div class="section-head"><h3 class="section-title">اقلام محموله</h3></div>
          <jip-table [columns]="lineColumns" [rows]="lineRows(x)" emptyMessage="قلمی ثبت نشده است.">
            <ng-template jipCell="sku" let-l><span class="mono">{{ l.sku }}</span></ng-template>
          </jip-table>
          <div class="section-head">
            <h3 class="section-title">تصاویر اختلاف</h3>
            <jip-button variant="ghost" size="sm" (clicked)="togglePhotos(x.id)">{{ expandedId() === x.id ? 'بستن تصاویر' : 'تصاویر' }}</jip-button>
          </div>
          @if (expandedId() === x.id) {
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
                label="عکس اختلاف (PNG/JPEG تا ۱۰ مگابایت)"
                accept="image/png,image/jpeg"
                [maxSizeBytes]="10 * 1024 * 1024"
                [uploading]="uploading()"
                (fileSelected)="onPhotoSelected(x.id, $event)"
              />
            </div>
          }
        </jip-card>
      }
      <jip-confirm-dialog
        [open]="pendingStatus() !== null"
        title="تغییر وضعیت محموله"
        [message]="pendingMessage()"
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
  host: { dir: 'rtl' },
})
export class ShipmentsComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' }, { key: 'salesOrderCode', label: 'سفارش فروش' },
    { key: 'itemsLabel', label: 'اقلام' }, { key: 'status', label: 'وضعیت' },
    { key: 'dateLabel', label: 'تاریخ' }, { key: 'actions', label: 'عملیات' },
  ];
  readonly lineColumns: TableColumn[] = [
    { key: 'sku', label: 'کالا' }, { key: 'orderedLabel', label: 'مقدار سفارش' },
    { key: 'shippedLabel', label: 'مقدار ارسال' }, { key: 'unitLabel', label: 'قیمت واحد' },
    { key: 'totalLabel', label: 'جمع' },
  ];

  readonly digits = faDigits;
  readonly formatQty = faFormatQty;
  readonly money = faMoney;
  readonly dateLabel = faDateLabel;

  readonly items = signal<Shipment[]>([]);
  readonly salesOrders = signal<SalesOrder[]>([]);
  readonly lines = signal<ShipmentLine[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingStatus = signal<PendingTransition | null>(null);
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
  readonly lineOrdered = signal('');
  readonly lineShipped = signal('');
  readonly linePrice = signal('');
  readonly rowStatuses = signal<Record<string, string>>({});
  readonly transitionReason = signal('');
  readonly selectedId = signal<string | null>(null);
  readonly expandedId = signal<string | null>(null);
  readonly photos = signal<StoredFileMeta[]>([]);
  readonly photoUrls = signal<Record<string, string>>({});
  readonly photosLoading = signal(false);
  readonly uploading = signal(false);
  private readonly ownerType = 'order';

  readonly salesOrderOptions = computed(() =>
    this.salesOrders().map((o) => ({ value: o.id, label: this.orderCode(o) })),
  );
  readonly selected = computed<Shipment | null>(() => {
    const id = this.selectedId();
    return id === null ? null : this.items().find((x) => x.id === id) ?? null;
  });
  readonly draftTotal = computed(() => sumLinesLabel(this.pricedLines(this.lines())));
  readonly statusOptions = computed(() => {
    const s = this.selected();
    return s === null ? [] : nextOptionsFor(s.status, SHIPMENT_ALLOWED_NEXT, SHIPMENT_STATUS_LABEL);
  });
  readonly needsReason = computed(() => {
    const id = this.selectedId();
    if (id === null) return false;
    const to = this.rowStatus(id);
    return to === 'disputed' || to === 'cancelled';
  });
  readonly pendingMessage = computed(() => {
    const pending = this.pendingStatus();
    if (pending === null) return '';
    if (pending.to === 'disputed') return 'برای این محموله مغایرت ثبت شود؟';
    if (pending.to === 'cancelled') return 'این محموله لغو شود؟ این عمل قطعی است.';
    return 'وضعیت محموله به «' + (SHIPMENT_STATUS_LABEL[pending.to] ?? pending.to) + '» تغییر کند؟';
  });
  readonly rows = computed<ShipmentRow[]>(() =>
    this.items().map((x) => ({
      id: x.id, code: x.code, salesOrderCode: this.salesOrderCode(x.salesOrderId),
      itemsLabel: this.itemsLabel(x), statusLabel: this.statusLabel(x.status),
      statusVariant: shipmentStatusVariant(x.status), status: x.status, dateLabel: this.dateLabel(x.createdAt),
    })),
  );

  ngOnInit(): void { void this.refresh(); }

  private orderCode(o: SalesOrder): string {
    return typeof o.code === 'string' && o.code.length > 0 ? o.code : '#' + o.id.slice(0, 8);
  }
  statusLabel(status: string): string { return SHIPMENT_STATUS_LABEL[status] ?? status; }
  statusVariant(status: string): StatusVariant { return shipmentStatusVariant(status); }
  salesOrderCode(id: string): string {
    const so = this.salesOrders().find((o) => o.id === id);
    return so !== undefined ? this.orderCode(so) : id;
  }
  itemsLabel(s: Shipment): string {
    const lines = s.lines ?? [];
    if (lines.length === 0) return '—';
    const skus = lines.map((l) => l.skuId).filter((v) => v.length > 0);
    return this.digits(lines.length) + ' قلم' + (skus.length > 0 ? ' — ' + skus.join('، ') : '');
  }
  private pricedLines(lines: readonly ShipmentLine[]): PricedLine[] {
    return lines.map((l) => ({ quantity: l.shippedQuantity, unitPriceRial: l.unitPriceRial, totalRial: l.totalRial }));
  }
  shipmentAmount(s: Shipment): string {
    if (typeof s.totalRial === 'string' && s.totalRial.length > 0) return this.money(s.totalRial);
    return sumLinesLabel(this.pricedLines(s.lines ?? []));
  }
  lineRows(s: Shipment): ShipmentLineRow[] {
    return (s.lines ?? []).map((l) => {
      const total = lineTotal({ quantity: l.shippedQuantity, unitPriceRial: l.unitPriceRial, totalRial: l.totalRial });
      return {
        sku: l.skuId, orderedLabel: this.formatQty(l.orderedQuantity),
        shippedLabel: this.formatQty(l.shippedQuantity), unitLabel: this.money(l.unitPriceRial),
        totalLabel: Number.isFinite(total) ? this.money(total) : '—',
      };
    });
  }
  scrollToForm(): void {
    if (typeof document === 'undefined') return;
    const form = document.getElementById('new-shipment-form');
    if (form !== null) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [shipments, orders] = await Promise.all([this.api.listShipments(), this.api.listSalesOrders()]);
      this.items.set(shipments);
      this.salesOrders.set(orders);
    } catch {
      this.error.set('خطا در دریافت محموله‌ها. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  pickSalesOrder(id: string): void {
    this.salesOrderId.set(id);
    const so = this.salesOrders().find((o) => o.id === id);
    if (so === undefined) return;
    this.buyerOrganizationId.set(so.buyerOrganizationId ?? '');
    this.sourcePurchaseOrderId.set(so.sourcePurchaseOrderId ?? '');
  }
  addLineDraft(): void {
    const lineId = this.lineId().trim();
    const sku = this.lineSku().trim();
    const ordered = this.lineOrdered().trim();
    const shipped = this.lineShipped().trim();
    const price = this.linePrice().trim();
    if ([lineId, sku, ordered, shipped, price].some((v) => v.length === 0)) return;
    this.lines.update((prev) =>
      prev.concat([{ lineId, skuId: sku, orderedQuantity: ordered, shippedQuantity: shipped, unitPriceRial: price }]),
    );
    this.lineId.set('');
    this.lineSku.set('');
    this.lineOrdered.set('');
    this.lineShipped.set('');
    this.linePrice.set('');
  }
  removeLine(index: number): void { this.lines.update((prev) => prev.filter((_, i) => i !== index)); }

  async create(): Promise<void> {
    const code = this.code().trim();
    const buyer = this.buyerOrganizationId().trim();
    const salesOrder = this.salesOrderId().trim();
    const sourcePo = this.sourcePurchaseOrderId().trim();
    if (code.length === 0 || buyer.length === 0 || salesOrder.length === 0 || sourcePo.length === 0 || this.lines().length === 0) {
      this.error.set('کد محموله، سفارش فروش، سازمان خریدار، سفارش خرید مبنا و دست‌کم یک قلم الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createShipment({
        code, buyerOrganizationId: buyer, salesOrderId: salesOrder,
        sourcePurchaseOrderId: sourcePo, lines: this.lines(),
      });
      this.code.set('');
      this.salesOrderId.set('');
      this.buyerOrganizationId.set('');
      this.sourcePurchaseOrderId.set('');
      this.lines.set([]);
      this.toast.success('محموله با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت محموله';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }

  toggleDetails(id: string): void {
    if (this.selectedId() === id) { this.closeDetails(); return; }
    this.closePhotos();
    this.selectedId.set(id);
    this.transitionReason.set('');
  }
  closeDetails(): void {
    this.closePhotos();
    this.selectedId.set(null);
    this.transitionReason.set('');
  }
  private firstAllowed(status: string): string {
    const opts = nextOptionsFor(status, SHIPMENT_ALLOWED_NEXT, SHIPMENT_STATUS_LABEL);
    return opts.length > 0 ? opts[0].value : '';
  }
  rowStatus(id: string): string {
    const explicit = this.rowStatuses()[id];
    if (explicit !== undefined) return explicit;
    const shipment = this.items().find((x) => x.id === id);
    return shipment === undefined ? '' : this.firstAllowed(shipment.status);
  }
  setRowStatus(id: string, status: string): void {
    this.rowStatuses.update((prev) => ({ ...prev, [id]: status }));
    if (status !== 'disputed' && status !== 'cancelled') this.transitionReason.set('');
  }

  askTransition(id: string, to: string): void {
    if (to.trim().length === 0) {
      this.error.set('برای این وضعیت انتقال بعدی تعریف نشده است.');
      return;
    }
    if (to === 'disputed' || to === 'cancelled') {
      const reason = this.transitionReason().trim();
      if (reason.length === 0) {
        this.error.set('دلیل مرجوعی یا لغو الزامی است.');
        return;
      }
      this.error.set(null);
      this.pendingStatus.set({ id, to, reason });
      return;
    }
    void this.doTransition(id, to, null);
  }
  async doPending(): Promise<void> {
    const pending = this.pendingStatus();
    if (pending === null || this.confirmBusy()) return;
    this.confirmBusy.set(true);
    try {
      await this.doTransition(pending.id, pending.to, pending.reason);
      this.pendingStatus.set(null);
      this.transitionReason.set('');
    } finally {
      this.confirmBusy.set(false);
    }
  }
  private async doTransition(id: string, to: string, reason: string | null): Promise<void> {
    this.error.set(null);
    try {
      const updated = await this.api.transitionShipment(id, to, reason);
      this.rowStatuses.update((prev) => ({ ...prev, [id]: this.firstAllowed(updated.status) }));
      this.toast.success('وضعیت محموله تغییر کرد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تغییر وضعیت';
      this.error.set(message);
      this.toast.error(message);
    }
  }

  togglePhotos(id: string): void {
    if (this.expandedId() === id) { this.closePhotos(); return; }
    this.closePhotos();
    this.expandedId.set(id);
    void this.loadPhotos(id);
  }
  private closePhotos(): void {
    const urls = this.photoUrls();
    for (const key of Object.keys(urls)) URL.revokeObjectURL(urls[key]);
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
        for (const key of Object.keys(entries)) URL.revokeObjectURL(entries[key]);
      }
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'خطای بارگذاری تصاویر');
      this.expandedId.set(null);
    } finally {
      this.photosLoading.set(false);
    }
  }
  async onPhotoSelected(id: string, file: File): Promise<void> {
    if (file === null || file === undefined) return;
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
    if (id === null || this.returning()) return;
    if (lineId.length === 0 || qty.length === 0 || reason.length === 0) {
      this.error.set('شناسه قلم، مقدار و دلیل مرجوعی الزامی‌اند.');
      return;
    }
    this.returning.set(true);
    this.error.set(null);
    try {
      await this.api.createShipmentReturn(id, {
        code: 'RET-' + Date.now().toString(36), lines: [{ lineId, quantity: qty }], reason,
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