import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { Rfq, RfqLine } from '../../core/wholesaler-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, DialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, ToastService, TableComponent, TableCellDirective, InputComponent } from '@jip/design-system-angular';

/**
 * صفحه درخواست‌های خرید (RFQ) بنکدار.
 * فهرست + ثبت درخواست جدید (کد، سازمان منبع، اقلام) + ارسال/لغو.
 */
@Component({
  selector: 'app-rfqs',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, DialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent],
  template: `
  <section class="page">
    <jip-page-header title="درخواست‌های خرید (RFQ)" subtitle="ثبت درخواست خرید از تأمین‌کننده و پیگیری وضعیت ارسال/لغو."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>ثبت درخواست جدید</h3>
      <div class="form-row">
        <jip-input label="کد" name="code" placeholder="RFQ-001" [value]="code()" (valueChange)="code.set($event)"></jip-input>
        <jip-input label="سازمان منبع" name="src" placeholder="org-supplier" [value]="sourceOrganizationId()" (valueChange)="sourceOrganizationId.set($event)"></jip-input>
      </div>
      <div class="form-row">
        <jip-input label="شناسه کالا (SKU)" name="sku" placeholder="sku-1" [value]="lineSku()" (valueChange)="lineSku.set($event)"></jip-input>
        <jip-input label="مقدار" name="qty" placeholder="10" inputmode="decimal" [value]="lineQty()" (valueChange)="lineQty.set($event)"></jip-input>
        <jip-button variant="secondary" (clicked)="addLineDraft()">افزودن قلم</jip-button>
      </div>
      @if (lines().length > 0) {
        <ul class="lines">
          @for (l of lines(); track l.skuId) {
            <li>{{ l.skuId }} — مقدار: {{ l.quantity }}
              <jip-button variant="ghost" size="sm" (clicked)="removeLine(l.skuId)">حذف</jip-button>
            </li>
          }
        </ul>
      }
      <jip-button variant="primary" [disabled]="creating()" (clicked)="create(code(), sourceOrganizationId())">
        {{ creating() ? 'در حال ثبت…' : 'ثبت درخواست' }}
      </jip-button>
    </jip-card>
    <jip-card>
      <h3>فهرست درخواست‌ها</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="هنوز درخواستی ثبت نشده است."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="source" let-r><span class="mono">{{ shortId(r.sourceOrganizationId) }}</span></ng-template>
          <ng-template jipCell="status" let-r>{{ rfqStatusFa(r.status) }}</ng-template>
          <ng-template jipCell="lines" let-r>{{ r.lines.length }}</ng-template>
          <ng-template jipCell="actions" let-r>
            <div class="actions">
              @if (r.status === 'draft') {
                <jip-button variant="secondary" (clicked)="pendingSubmit.set(r.id)">ارسال</jip-button>
              }
              @if (r.status === 'draft' || r.status === 'submitted') {
                <jip-button variant="ghost" size="sm" (clicked)="openCancel(r.id)">لغو</jip-button>
              }
            </div>
          </ng-template>
        </jip-table>
      }
    </jip-card>
    <jip-confirm-dialog
      [open]="pendingSubmit() !== null"
      title="ارسال درخواست"
      message="این درخواست برای تأمین‌کننده ارسال شود؟"
      confirmText="ارسال"
      cancelText="انصراف"
      [danger]="false"
      [loading]="confirmBusy()"
      (confirm)="doSubmit()"
      (cancel)="pendingSubmit.set(null)"
    ></jip-confirm-dialog>
    <jip-dialog dir="rtl" title="لغو درخواست" [open]="cancelOpen()" (close)="cancelOpen.set(false)">
      <jip-input label="دلیل لغو" name="cancelReason" placeholder="انصراف از خرید" [value]="cancelReason()" (valueChange)="cancelReason.set($event)"></jip-input>
      <div class="modal-actions">
        <jip-button variant="secondary" (clicked)="cancelOpen.set(false)">انصراف</jip-button>
        <jip-button variant="danger" [disabled]="cancelling()" (clicked)="doCancel()">{{ cancelling() ? 'در حال لغو…' : 'تأیید لغو' }}</jip-button>
      </div>
    </jip-dialog>
  </section>
  `,
  styles: `    .modal-field { display: grid; gap: var(--space-1); margin: 0; }
    .modal-actions { display: flex; gap: var(--space-2); justify-content: flex-end; margin-block-start: var(--space-4); }
    .modal-grid { display: grid; gap: var(--space-3); }
  `,
  host: { dir: 'rtl' },
})
export class RfqsComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [{ key: 'code', label: 'کد' }, { key: 'source', label: 'منبع' }, { key: 'status', label: 'وضعیت' }, { key: 'lines', label: 'اقلام' }, { key: 'actions', label: 'اقدام' }];

  readonly items = signal<Rfq[]>([]);
  readonly lines = signal<RfqLine[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingSubmit = signal<string | null>(null);
  readonly cancelOpen = signal(false);
  readonly cancelId = signal<string | null>(null);
  readonly cancelReason = signal('انصراف از خرید');
  readonly code = signal('');
  readonly sourceOrganizationId = signal('');
  readonly lineSku = signal('');
  readonly lineQty = signal('');
  readonly cancelling = signal(false);

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listRfqs());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  shortId(id: string): string {
    return '#' + id.slice(0, 8);
  }

  rfqStatusFa(status: string): string {
    const label: Record<string, string> = { draft: 'پیش‌نویس', submitted: 'ثبت‌شده', cancelled: 'لغوشده', closed: 'بسته‌شده' };
    return label[status] ?? status;
  }

  addLineDraft(): void {
    this.addLine(this.lineSku(), this.lineQty());
    this.lineSku.set('');
    this.lineQty.set('');
  }

  addLine(skuId: string, quantity: string): void {
    const sku = skuId.trim();
    const qty = quantity.trim();
    if (sku.length === 0 || qty.length === 0) {
      return;
    }
    this.lines.update(function (prev) {
      return prev.concat([{ skuId: sku, quantity: qty }]);
    });
  }

  removeLine(skuId: string): void {
    this.lines.update(function (prev) {
      return prev.filter(function (l) {
        return l.skuId !== skuId;
      });
    });
  }

  async create(code: string, sourceOrganizationId: string): Promise<void> {
    if (code.trim().length === 0 || sourceOrganizationId.trim().length === 0) {
      this.error.set('کد و سازمان منبع الزامی‌اند.');
      return;
    }
    if (this.lines().length === 0) {
      this.error.set('دست‌کم یک قلم کالا اضافه کنید.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createRfq({ code: code.trim(), sourceOrganizationId: sourceOrganizationId.trim(), lines: this.lines() });
      this.lines.set([]);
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

  async doSubmit(): Promise<void> {
    const id = this.pendingSubmit();
    if (id === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    this.error.set(null);
    try {
      await this.api.submitRfq(id);
      this.toast.success('درخواست با موفقیت ارسال شد.');
      this.pendingSubmit.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ارسال';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirmBusy.set(false);
    }
  }

  openCancel(id: string): void {
    this.error.set(null);
    this.cancelId.set(id);
    this.cancelReason.set('انصراف از خرید');
    this.cancelOpen.set(true);
  }

  async doCancel(): Promise<void> {
    const id = this.cancelId();
    const reason = this.cancelReason().trim();
    if (id === null || this.cancelling()) {
      return;
    }
    if (reason.length === 0) {
      this.error.set('دلیل لغو الزامی است.');
      return;
    }
    this.cancelling.set(true);
    this.error.set(null);
    try {
      await this.api.cancelRfq(id, reason);
      this.toast.success('درخواست لغو شد.');
      this.cancelOpen.set(false);
      this.cancelId.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای لغو';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.cancelling.set(false);
    }
  }
}
