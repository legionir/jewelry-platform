import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ConsumerSessionService } from '../../core/consumer-session.service';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { FavoriteView } from '../../core/discovery-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { PageHeaderComponent, AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, InputComponent, SelectComponent, ToastService, TableComponent, TableCellDirective, LoadingStateComponent, FormRowComponent } from '@jip/design-system-angular';

/** علاقه‌مندی‌های مصرف‌کننده: ثبت، فهرست و حذف با کلید مصرف‌کننده. */
@Component({
  selector: 'app-favorites',
  standalone: true,
  imports: [ AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, InputComponent, SelectComponent, TableComponent, TableCellDirective, LoadingStateComponent, FormRowComponent, PageHeaderComponent ],
  template: `
  <section class="page"><jip-page-header [level]="1" title="علاقه‌مندی‌ها" [subtitle]="'فهرست علاقه‌مندی‌های شما با کلید مصرف‌کننده: ' + key()"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}@if (notice() !== null) {<jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>}<jip-card><h3>افزودن علاقه‌مندی</h3><jip-form-row><jip-select label="نوع" name="favorite-kind" [options]="kindOptions" [value]="kind()" (valueChange)="kind.set($event)"></jip-select><jip-input label="ارجاع" name="favorite-ref" placeholder="شناسه فروشنده یا آگهی" [value]="refId()" (valueChange)="refId.set($event)"></jip-input><jip-button variant="primary" [disabled]="saving()" (clicked)="add()">افزودن</jip-button></jip-form-row></jip-card><jip-card><h3>فهرست ({{ items().length }})</h3><jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>@if (loading()) {<jip-loading-state></jip-loading-state>} @else if (items().length === 0) {
        <jip-empty-state title="علاقه‌مندی ثبت نشده است."></jip-empty-state>} @else {<jip-table [columns]="columns" [rows]="items()">
  <ng-template jipCell="ref" let-f><span class="mono">{{ f.refId }}</span></ng-template>
  <ng-template jipCell="actions" let-f><jip-button variant="secondary" (clicked)="pendingRemove.set({ kind: f.kind, refId: f.refId })">حذف</jip-button></ng-template>
</jip-table>}</jip-card></section><jip-confirm-dialog [open]="pendingRemove() !== null" title="حذف علاقه‌مندی" message="این علاقه‌مندی حذف شود؟" confirmText="حذف" cancelText="انصراف" [danger]="false" [loading]="confirmBusy()" (confirm)="doRemove()" (cancel)="pendingRemove.set(null)"></jip-confirm-dialog>
  `,
  host: { dir: 'rtl' },
})
export class FavoritesComponent implements OnInit {
  private readonly api = inject(DiscoveryApiService);
  private readonly toast = inject(ToastService);
  private readonly session = inject(ConsumerSessionService);

  readonly columns: TableColumn[] = [
    { key: 'kind', label: 'نوع' },
    { key: 'ref', label: 'ارجاع' },
    { key: 'actions', label: '' },
  ];
  readonly items = signal<FavoriteView[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly kind = signal('seller');
  readonly kindOptions = [
    { value: 'seller', label: 'فروشنده' },
    { value: 'listing', label: 'آگهی' },
  ];
  readonly refId = signal('');
  readonly confirmBusy = signal(false);
  readonly pendingRemove = signal<{ kind: string; refId: string } | null>(null);

  key(): string {
    return this.session.consumerKey();
  }

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listFavorites());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async add(): Promise<void> {
    if (this.refId().trim().length === 0) {
      this.error.set('ارجاع الزامی است.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.api.addFavorite(this.kind(), this.refId().trim());
      this.notice.set('علاقه‌مندی ثبت شد.');
      this.toast.success('علاقه‌مندی ثبت شد.');
      this.refId.set('');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.saving.set(false);
    }
  }

  async doRemove(): Promise<void> {
    const pending = this.pendingRemove();
    if (pending === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    this.error.set(null);
    try {
      await this.api.removeFavorite(pending.kind, pending.refId);
      this.toast.success('علاقه‌مندی حذف شد.');
      this.pendingRemove.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای حذف';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirmBusy.set(false);
    }
  }
}