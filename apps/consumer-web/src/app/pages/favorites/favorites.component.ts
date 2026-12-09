import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ConsumerSessionService } from '../../core/consumer-session.service';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { FavoriteView } from '../../core/discovery-api.service';
import { ConfirmDialogComponent, ToastService } from '@jip/design-system-angular';

/** علاقه‌مندی‌های مصرف‌کننده: ثبت، فهرست و حذف با کلید مصرف‌کننده. */
@Component({
  selector: 'app-favorites',
  standalone: true,
  imports: [ConfirmDialogComponent],
  template: '<section class=\'page\'><h2>علاقه‌مندی‌ها</h2><p class=\'muted\'>فهرست علاقه‌مندی‌های شما با کلید مصرف‌کننده: <span class=\'mono\'>{{ key() }}</span></p>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '@if (notice() !== null) {<div class=\'alert-ok\'>{{ notice() }}</div>}' + '<div class=\'card\'><h3>افزودن علاقه‌مندی</h3><div class=\'form-row\'><label>نوع<select [value]=\'kind()\' (change)=\'kind.set($any($event.target).value)\'><option value=\'seller\'>فروشنده</option><option value=\'listing\'>آگهی</option></select></label><label>ارجاع<input placeholder=\'شناسه فروشنده یا آگهی\' [value]=\'refId()\' (input)=\'refId.set($any($event.target).value)\' /></label><button type=\'button\' class=\'btn-primary\' [disabled]=\'saving()\' (click)=\'add()\'>افزودن</button></div></div>' + '<div class=\'card\'><h3>فهرست ({{ items().length }})</h3><button type=\'button\' class=\'btn-outline\' (click)=\'refresh()\'>به‌روزرسانی</button>' + '@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (items().length === 0) {<p class=\'muted\'>علاقه‌مندی ثبت نشده است.</p>} @else {<table class=\'tbl\'><thead><tr><th>نوع</th><th>ارجاع</th><th></th></tr></thead><tbody>@for (f of items(); track f.id) {<tr><td>{{ f.kind }}</td><td class=\'mono\'>{{ f.refId }}</td><td><button type=\'button\' class=\'btn-outline\' (click)=\'pendingRemove.set({ kind: f.kind, refId: f.refId })\'>حذف</button></td></tr>}</tbody></table>}</div></section>' + '<jip-confirm-dialog [open]="pendingRemove() !== null" title="حذف علاقه‌مندی" message="این علاقه‌مندی حذف شود؟" confirmText="حذف" cancelText="انصراف" [danger]="false" [loading]="confirmBusy()" (confirm)="doRemove()" (cancel)="pendingRemove.set(null)"></jip-confirm-dialog>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } .alert-ok { background: #eef7ec; border: 1px solid #9cc49a; color: #1d5c1d; border-radius: 6px; padding: 0.6rem; } '],
  host: { dir: 'rtl' },
})
export class FavoritesComponent implements OnInit {
  private readonly api = inject(DiscoveryApiService);
  private readonly toast = inject(ToastService);
  private readonly session = inject(ConsumerSessionService);

  readonly items = signal<FavoriteView[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly kind = signal('seller');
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