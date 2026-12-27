import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ConfirmDialogComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  PageHeaderComponent,
  SelectComponent,
  SkeletonComponent,
} from '@jip/design-system-angular';
import { ToastService } from '@jip/design-system-angular';
import { formatDateJalali, toPersianDigits } from '@jip/formatting';
import { ConsumerSessionService } from '../../core/consumer-session.service';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { FavoriteView } from '../../core/discovery-api.service';

type KindMeta = { label: string; variant: 'info' | 'success' };

const KIND_META: Record<string, KindMeta> = {
  seller: { label: 'فروشنده', variant: 'info' },
  listing: { label: 'آگهی / محصول', variant: 'success' },
};

/** علاقه‌مندی‌های مصرف‌کننده: ثبت، فهرست و حذف با کلید مصرف‌کننده. */
@Component({
  selector: 'app-favorites',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    RouterLink,
    SelectComponent,
    SkeletonComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header [level]="1" title="علاقه‌مندی‌ها" subtitle="محصولاتی که ذخیره کرده‌اید">
        <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }
      @if (notice() !== null) {
        <jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>
      }

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">افزودن علاقه‌مندی</h2>
          <p class="muted">شناسه محصول (SKU) یا فروشنده را وارد کنید.</p>
        </div>
        <jip-form-row>
          <jip-select
            label="نوع"
            name="favorite-kind"
            [options]="kindOptions"
            [value]="kind()"
            (valueChange)="kind.set($event)"
          ></jip-select>
          <jip-input
            [label]="refLabel()"
            name="favorite-ref"
            [placeholder]="kind() === 'listing' ? 'SKU-1001' : 'org-...'"
            [value]="refId()"
            (valueChange)="refId.set($event)"
          ></jip-input>
          <jip-button variant="primary" [disabled]="saving()" (clicked)="add()">
            {{ saving() ? 'در حال افزودن…' : 'افزودن' }}
          </jip-button>
        </jip-form-row>
      </jip-card>

      <div>
        <div class="section-head">
          <h2 class="section-title">فهرست ({{ digits(items().length) }})</h2>
          <span class="muted mono">{{ key() }}</span>
        </div>

        @if (loading()) {
          <div class="card-grid">
            @for (n of skeletons; track n) {
              <jip-card padding="md">
                <jip-skeleton shape="rect" width="100%" height="120px"></jip-skeleton>
                <jip-skeleton shape="rect" width="70%" height="16px"></jip-skeleton>
                <jip-skeleton shape="rect" width="40%" height="12px"></jip-skeleton>
              </jip-card>
            }
          </div>
        } @else if (items().length === 0) {
          <jip-empty-state
            title="لیست علاقه‌مندی‌ها خالی است."
            description="محصولات مورد علاقهٔ خود را از کاتالوگ اضافه کنید."
            actionLabel="رفتن به کاتالوگ"
            (action)="goCatalog()"
          ></jip-empty-state>
        } @else {
          <div class="card-grid">
            @for (f of items(); track f.id) {
              <jip-card padding="md">
                <div class="media-box" aria-hidden="true">بدون تصویر</div>
                <div>
                  <div class="chips">
                    <jip-badge [variant]="kindMeta(f.kind).variant" [label]="kindMeta(f.kind).label"></jip-badge>
                  </div>
                  <span class="mono">{{ f.refId }}</span>
                  <p class="muted">ثبت: {{ date(f.createdAt) }}</p>
                </div>
                <div class="card-footer">
                  <a class="link" [routerLink]="favoriteLink(f)">مشاهده</a>
                  <jip-button
                    variant="danger"
                    size="sm"
                    (clicked)="pendingRemove.set({ kind: f.kind, refId: f.refId })"
                  >
                    حذف
                  </jip-button>
                </div>
              </jip-card>
            }
          </div>
        }
      </div>
    </section>

    <jip-confirm-dialog
      [open]="pendingRemove() !== null"
      title="حذف علاقه‌مندی"
      message="این علاقه‌مندی حذف شود؟"
      confirmText="حذف"
      cancelText="انصراف"
      [danger]="true"
      [loading]="confirmBusy()"
      (confirm)="doRemove()"
      (cancel)="pendingRemove.set(null)"
    ></jip-confirm-dialog>
  `,
  host: { dir: 'rtl' },
})
export class FavoritesComponent implements OnInit {
  private readonly api = inject(DiscoveryApiService);
  private readonly toast = inject(ToastService);
  private readonly session = inject(ConsumerSessionService);
  private readonly router = inject(Router);

  readonly items = signal<FavoriteView[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly kind = signal('seller');
  readonly kindOptions = [
    { value: 'seller', label: 'فروشنده' },
    { value: 'listing', label: 'آگهی / محصول' },
  ];
  readonly refId = signal('');
  readonly confirmBusy = signal(false);
  readonly pendingRemove = signal<{ kind: string; refId: string } | null>(null);
  readonly skeletons = [1, 2, 3];

  readonly refLabel = computed(() => (this.kind() === 'listing' ? 'شناسه محصول (SKU)' : 'شناسه فروشنده'));

  key(): string {
    return this.session.consumerKey();
  }

  digits(value: number): string {
    return toPersianDigits(String(value));
  }

  date(iso: string): string {
    return formatDateJalali(iso);
  }

  kindMeta(kind: string): KindMeta {
    return KIND_META[kind] ?? { label: kind, variant: 'info' };
  }

  favoriteLink(f: FavoriteView): string[] {
    return f.kind === 'seller' ? ['/sellers', f.refId] : ['/catalog', f.refId];
  }

  goCatalog(): void {
    void this.router.navigate(['/catalog']);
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
      this.error.set('شناسه الزامی است.');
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
      this.notice.set('علاقه‌مندی حذف شد.');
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
