import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { Rfq, RfqLine } from '../../core/wholesaler-api.service';
import { ConfirmDialogComponent, DialogComponent, ToastService } from '@jip/design-system-angular';

/**
 * صفحه درخواست‌های خرید (RFQ) بنکدار.
 * فهرست + ثبت درخواست جدید (کد، سازمان منبع، اقلام) + ارسال/لغو.
 */
@Component({
  selector: 'app-rfqs',
  standalone: true,
  imports: [ConfirmDialogComponent, DialogComponent],
  template: `
  <section class="page">
    <h2>درخواست‌های خرید (RFQ)</h2>
    <p class="page-desc">ثبت درخواست خرید از تأمین‌کننده و پیگیری وضعیت ارسال/لغو.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>ثبت درخواست جدید</h3>
      <div class="form-row">
        <label>کد <input #code placeholder="RFQ-001" /></label>
        <label>سازمان منبع <input #src placeholder="org-supplier" /></label>
      </div>
      <div class="form-row">
        <label>شناسه کالا (SKU) <input #sku placeholder="sku-1" /></label>
        <label>مقدار <input #qty placeholder="10" inputmode="decimal" /></label>
        <button type="button" class="btn-outline" (click)="addLine(sku.value, qty.value); sku.value=''; qty.value=''">افزودن قلم</button>
      </div>
      @if (lines().length > 0) {
        <ul class="lines">
          @for (l of lines(); track l.skuId) {
            <li>{{ l.skuId }} — مقدار: {{ l.quantity }}
              <button type="button" class="btn-link" (click)="removeLine(l.skuId)">حذف</button>
            </li>
          }
        </ul>
      }
      <button type="button" class="btn-primary" [disabled]="creating()" (click)="create(code.value, src.value)">
        {{ creating() ? 'در حال ثبت…' : 'ثبت درخواست' }}
      </button>
    </div>
    <div class="card">
      <h3>فهرست درخواست‌ها</h3>
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">هنوز درخواستی ثبت نشده است.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>کد</th><th>منبع</th><th>وضعیت</th><th>اقلام</th><th>اقدام</th></tr></thead>
          <tbody>
            @for (r of items(); track r.id) {
              <tr>
                <td>{{ r.code }}</td>
                <td class="mono">{{ shortId(r.sourceOrganizationId) }}</td>
                <td>{{ rfqStatusFa(r.status) }}</td>
                <td>{{ r.lines.length }}</td>
                <td class="actions">
                  @if (r.status === 'draft') {
                    <button type="button" class="btn-outline" (click)="pendingSubmit.set(r.id)">ارسال</button>
                  }
                  @if (r.status === 'draft' || r.status === 'submitted') {
                    <button type="button" class="btn-link" (click)="openCancel(r.id)">لغو</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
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
      <label class="modal-field">دلیل لغو
        <input [value]="cancelReason()" (input)="cancelReason.set($any($event.target).value)" placeholder="انصراف از خرید" />
      </label>
      <div class="modal-actions">
        <button type="button" class="btn-outline" (click)="cancelOpen.set(false)">انصراف</button>
        <button type="button" class="btn-danger" [disabled]="cancelling()" (click)="doCancel()">{{ cancelling() ? 'در حال لغو…' : 'تأیید لغو' }}</button>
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
input { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }
.btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; }
.btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; }
.btn-link { background: none; border: none; color: #a33; cursor: pointer; }
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.actions { display: flex; gap: 0.4rem; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
.lines { margin: 0; padding-inline-start: 1.2rem; }
.modal-field { display: grid; gap: 0.3rem; font-size: 0.85rem; margin: 0; }
.modal-field input { padding: 0.4rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }
.modal-actions { display: flex; gap: 0.5rem; justify-content: flex-end; margin-block-start: 1rem; }
.btn-danger { background: #c0392b; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; }
.btn-danger:disabled { opacity: 0.6; cursor: not-allowed; }
  `,
  host: { dir: 'rtl' },
})
export class RfqsComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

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
