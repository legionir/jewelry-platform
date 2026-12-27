import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
} from '@jip/design-system-angular';
import { toPersianDigits } from '@jip/formatting';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { SellerProfileView } from '../../core/discovery-api.service';

/** فهرست فروشندگان عمومی با جست‌وجو بر اساس نام/شهر/قابلیت. */
@Component({
  selector: 'app-sellers',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    RouterLink,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header
        title="فروشندگان"
        subtitle="جست‌وجوی فروشندگان بر اساس نام، شهر و قابلیت. فقط اطلاعات عمومی نمایش داده می‌شود."
      ></jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="search()"></jip-alert>
      }

      <jip-card padding="lg">
        <jip-form-row>
          <jip-input label="جست‌وجوی نام" name="seller-q" placeholder="نام فروشگاه" [value]="q()" (valueChange)="q.set($event)"></jip-input>
          <jip-input label="شهر" name="seller-city" placeholder="تهران" [value]="city()" (valueChange)="city.set($event)"></jip-input>
          <jip-input label="قابلیت" name="seller-capability" placeholder="مثلاً سکه" [value]="capability()" (valueChange)="capability.set($event)"></jip-input>
          <jip-button variant="primary" (clicked)="search()">جست‌وجو</jip-button>
        </jip-form-row>
      </jip-card>

      <p class="muted">نتایج ({{ digits(total()) }})</p>

      @if (loading()) {
        <jip-loading-state label="در حال بارگذاری فروشندگان…"></jip-loading-state>
      } @else if (items().length === 0) {
        <jip-empty-state title="فروشنده‌ای یافت نشد" description="عبارت جست‌وجو یا فیلترها را تغییر دهید."></jip-empty-state>
      } @else {
        <div class="grid2">
          @for (s of items(); track s.organizationId) {
            <a class="product-card seller-card" [routerLink]="['/sellers', s.organizationId]">
              <div class="seller-card__head">
                <span class="avatar-circle" aria-hidden="true">{{ initial(s.displayName) }}</span>
                <div>
                  <h3>{{ s.displayName }}</h3>
                  <p class="muted">{{ s.city }}</p>
                </div>
              </div>
              <div class="chips">
                @for (c of s.capabilities; track c) {
                  <span class="chip">{{ c }}</span>
                }
                @if (s.capabilities.length === 0) {
                  <span class="chip">—</span>
                }
                @if (s.verified) {
                  <jip-badge variant="success" label="تأییدشده"></jip-badge>
                }
              </div>
              @if (s.bio.length > 0) {
                <p class="muted">{{ s.bio }}</p>
              }
              <span class="link">مشاهده و ثبت استعلام</span>
            </a>
          }
        </div>
      }
    </section>
  `,
  host: { dir: 'rtl' },
})
export class SellersComponent implements OnInit {
  private readonly api = inject(DiscoveryApiService);

  readonly q = signal('');
  readonly city = signal('');
  readonly capability = signal('');
  readonly items = signal<SellerProfileView[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.search();
  }

  digits(value: number): string {
    return toPersianDigits(String(value));
  }

  initial(name: string): string {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed.slice(0, 1) : '—';
  }

  async search(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await this.api.searchSellers({ q: this.q(), city: this.city(), capability: this.capability(), limit: 50, offset: 0 });
      this.items.set(result.items);
      this.total.set(result.total);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطا در دریافت فهرست فروشندگان.');
    } finally {
      this.loading.set(false);
    }
  }
}
