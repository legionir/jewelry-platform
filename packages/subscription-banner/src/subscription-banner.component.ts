/**
 * @jip/subscription-banner — کامپوننت بنر وضعیت اشتراک + پنل تمدید.
 *
 * در AppShell هر اپ صنفی (خرده‌فروش، عمده‌فروش، تولیدکننده، کیفی) قرار می‌گیرد:
 *   - در بارگذاری، اشتراک سازمان فعال را می‌خواند و در صورت trial در شرف پایان،
 *     مهلت پرداخت (grace)، پایان دوره یا وضعیت غیرفعال، بنر مناسب نشان می‌دهد.
 *   - پاسخ 403 با کد SUBSCRIPTION_INACTIVE (از هر کلاینټ API اپ) بنر «تمدید» را فعال می‌کند.
 *   - دکمه‌ی اقدام، پنل تمدید را باز می‌کند: فاکتورهای پرداختنی + شروع پرداخت درگاه.
 *
 * خواندن داده هرگز توسط این کامپوننت مسدود نمی‌شود؛ فقط اطلاع‌رسانی و اقدام تمدید.
 */

import { Component, computed, effect, inject, signal } from '@angular/core';
import { AlertComponent } from '@jip/design-system-angular';
import { formatDateJalali, formatRial } from '@jip/formatting';
import { SUBSCRIPTION_BANNER_CONFIG } from './subscription-config';
import { SubscriptionInactiveStore } from './subscription-inactive.store';
import {
  fetchInvoices,
  fetchSubscription,
  isSafeRedirect,
  startInvoicePayment,
  SubscriptionApiError,
  type InvoiceSummary,
  type SubscriptionApiConfig,
} from './subscription-api';
import {
  evaluateSubscriptionNotice,
  hasAccess,
  inactiveResponseNotice,
  payableInvoices,
  type SubscriptionNotice,
  type SubscriptionSnapshot,
} from './subscription-notice';

@Component({
  selector: 'jip-subscription-banner',
  standalone: true,
  imports: [AlertComponent],
  template: `
    @if (notice(); as n) {
      <div class="jip-sub-banner" dir="rtl">
        <jip-alert
          [variant]="n.tone"
          [message]="n.title + ' — ' + n.message"
          [actionLabel]="n.ctaLabel ?? ''"
          (action)="onAction()"
        ></jip-alert>
      </div>
    }
    @if (panelOpen()) {
      <section class="jip-sub-panel" role="region" aria-label="تمدید اشتراک" dir="rtl">
        <header class="jip-sub-panel__head">
          <h2 class="jip-sub-panel__title">تمدید اشتراک</h2>
          <button type="button" class="jip-sub-panel__close" (click)="closePanel()" aria-label="بستن بخش تمدید">✕</button>
        </header>

        @if (invoicesLoading()) {
          <p class="jip-sub-panel__hint" role="status">در حال بارگذاری فاکتورها…</p>
        } @else if (invoicesError() !== null) {
          <p class="jip-sub-panel__error" role="alert">{{ invoicesError() }}</p>
          <button type="button" class="jip-sub-btn" (click)="loadInvoices()">تلاش دوباره</button>
        } @else if (invoices().length === 0) {
          <p class="jip-sub-panel__hint">
            فاکتور پرداختنی برای این سازمان ثبت نشده است. برای صدور فاکتور تمدید با پشتیبانی پلتفرم تماس بگیرید.
          </p>
        } @else {
          <ul class="jip-sub-invoices">
            @for (inv of invoices(); track inv.id) {
              <li class="jip-sub-invoices__item">
                <span class="jip-sub-invoices__num">فاکتور {{ inv.number }}</span>
                <span class="jip-sub-invoices__amount">{{ amount(inv.amountRial) }}</span>
                <span class="jip-sub-invoices__due">{{ dueLabel(inv.dueAt) }}</span>
                <button
                  type="button"
                  class="jip-sub-btn"
                  (click)="pay(inv)"
                  [disabled]="payingId() === inv.id"
                >
                  {{ payingId() === inv.id ? 'در حال انتقال به درگاه…' : 'پرداخت' }}
                </button>
              </li>
            }
          </ul>
        }

        @if (paymentMessage() !== null) {
          <p class="jip-sub-panel__hint" role="status">{{ paymentMessage() }}</p>
          <button type="button" class="jip-sub-btn jip-sub-btn--ghost" (click)="refresh()">بررسی مجدد وضعیت</button>
        }
        <p class="jip-sub-panel__note">
          پس از تأیید پرداخت در درگاه، وضعیت اشتراک به‌صورت خودکار فعال می‌شود. تا آن زمان خواندن داده‌ها و خروجی‌گیری باز است.
        </p>
      </section>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .jip-sub-banner {
        margin-block-end: var(--space-3);
      }
      .jip-sub-panel {
        margin-block-end: var(--space-4);
        padding: var(--space-4);
        background: var(--color-surface);
        border: var(--border-width-thin) solid var(--color-border);
        border-radius: var(--radius-md);
      }
      .jip-sub-panel__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        margin-block-end: var(--space-3);
      }
      .jip-sub-panel__title {
        margin: 0;
        font-size: var(--font-size-md);
        font-weight: var(--font-weight-semibold);
        color: var(--color-on-surface);
      }
      .jip-sub-panel__close {
        border: none;
        background: transparent;
        color: var(--color-on-surface-muted);
        font-size: var(--font-size-md);
        cursor: pointer;
        padding: var(--space-1);
        border-radius: var(--radius-full);
      }
      .jip-sub-panel__close:focus-visible,
      .jip-sub-btn:focus-visible {
        outline: none;
        box-shadow: 0 0 0 var(--focus-ring-width) var(--focus-ring-color);
      }
      .jip-sub-panel__hint,
      .jip-sub-panel__note {
        margin: var(--space-2) 0;
        font-size: var(--font-size-sm);
        color: var(--color-on-surface-muted);
      }
      .jip-sub-panel__error {
        margin: var(--space-2) 0;
        font-size: var(--font-size-sm);
        color: var(--color-danger);
      }
      .jip-sub-invoices {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
      }
      .jip-sub-invoices__item {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-4);
        padding: var(--space-3);
        background: var(--color-surface-sunken);
        border-radius: var(--radius-sm);
        font-size: var(--font-size-sm);
      }
      .jip-sub-invoices__num {
        font-weight: var(--font-weight-semibold);
      }
      .jip-sub-invoices__amount {
        font-variant-numeric: tabular-nums;
      }
      .jip-sub-invoices__due {
        color: var(--color-on-surface-muted);
      }
      .jip-sub-btn {
        margin-inline-start: auto;
        border: var(--border-width-thin) solid var(--color-primary);
        border-radius: var(--radius-sm);
        background: var(--color-primary);
        color: var(--color-on-primary);
        font: inherit;
        font-weight: var(--font-weight-semibold);
        padding: var(--space-1) var(--space-4);
        cursor: pointer;
      }
      .jip-sub-btn:disabled {
        opacity: 0.6;
        cursor: progress;
      }
      .jip-sub-btn--ghost {
        background: transparent;
        color: var(--color-primary);
        margin-inline-start: var(--space-2);
      }
      @media (max-width: 640px) {
        .jip-sub-invoices__item {
          flex-direction: column;
          align-items: stretch;
        }
        .jip-sub-btn {
          margin-inline-start: 0;
          inline-size: 100%;
          min-block-size: 44px;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .jip-sub-btn,
        .jip-sub-panel__close {
          transition: none;
        }
      }
    `,
  ],
})
export class SubscriptionBannerComponent {
  private readonly config = inject(SUBSCRIPTION_BANNER_CONFIG);
  private readonly inactiveStore = inject(SubscriptionInactiveStore);

  private readonly organizationId = signal<string | null>(null);
  private readonly snapshot = signal<SubscriptionSnapshot | null>(null);

  /** پنل تمدید باز است؟ */
  readonly panelOpen = signal(false);
  readonly invoices = signal<InvoiceSummary[]>([]);
  readonly invoicesLoading = signal(false);
  readonly invoicesError = signal<string | null>(null);
  readonly payingId = signal<string | null>(null);
  readonly paymentMessage = signal<string | null>(null);

  /** بنر قابل نمایش؛ null یعنی هیچ بنری لازم نیست. */
  readonly notice = computed<SubscriptionNotice | null>(() => {
    if (this.inactiveStore.inactive()) {
      return inactiveResponseNotice(this.inactiveStore.detail());
    }
    return evaluateSubscriptionNotice(this.snapshot(), this.now());
  });

  constructor() {
    effect(() => {
      const org = this.config.organizationId();
      this.organizationId.set(org);
      if (org !== null && org !== '') {
        void this.refresh(org);
      } else {
        this.snapshot.set(null);
      }
    });
  }

  private now(): Date {
    return this.config.now !== undefined ? this.config.now() : new Date();
  }

  private api(): SubscriptionApiConfig {
    return { baseUrl: this.config.baseUrl, headers: this.config.headers() };
  }

  /** خواندن دوباره‌ی اشتراک (پس از پرداخت یا تغییر سازمان). */
  async refresh(orgOverride?: string | null): Promise<void> {
    const org = orgOverride ?? this.organizationId();
    if (org === null || org === '') return;
    try {
      const sub = await fetchSubscription(this.api(), org);
      this.snapshot.set(sub);
      if (sub !== null && hasAccess(sub, this.now())) {
        this.inactiveStore.clear();
      }
    } catch (err) {
      if (err instanceof SubscriptionApiError && err.code === 'SUBSCRIPTION_INACTIVE') {
        this.inactiveStore.notifyInactive(err.message);
      }
      // خطای شبکه/۵۰۰: بنر وضعیت قبلی حفظ می‌شود و صفحه مختل نمی‌شود.
    }
  }

  /** دکمه‌ی اقدام بنر: باز/بستن پنل تمدید. */
  async onAction(): Promise<void> {
    if (this.panelOpen()) {
      this.panelOpen.set(false);
      return;
    }
    this.panelOpen.set(true);
    await this.loadInvoices();
  }

  closePanel(): void {
    this.panelOpen.set(false);
  }

  /** بارگذاری فاکتورهای قابل پرداخت سازمان. */
  async loadInvoices(): Promise<void> {
    const org = this.organizationId();
    if (org === null || org === '') return;
    this.invoicesLoading.set(true);
    this.invoicesError.set(null);
    try {
      const all = await fetchInvoices(this.api(), org);
      this.invoices.set(payableInvoices(all));
    } catch (err) {
      this.invoicesError.set(err instanceof Error ? err.message : 'خطا در دریافت فاکتورها');
    } finally {
      this.invoicesLoading.set(false);
    }
  }

  /** شروع پرداخت فاکتور؛ در صورت داشتن redirectUrl امن، انتقال به درگاه. */
  async pay(invoice: InvoiceSummary): Promise<void> {
    if (this.payingId() !== null) return;
    this.payingId.set(invoice.id);
    this.paymentMessage.set(null);
    try {
      const result = await startInvoicePayment(this.api(), invoice.id);
      if (isSafeRedirect(result.redirectUrl)) {
        globalThis.location?.assign(result.redirectUrl);
        return;
      }
      this.paymentMessage.set(
        'پرداخت آغاز شد (کد پیگیری درگاه: ' +
          result.gatewayRef +
          '). پس از تأیید درگاه، وضعیت اشتراک به‌روز می‌شود.',
      );
    } catch (err) {
      this.paymentMessage.set(err instanceof Error ? err.message : 'خطا در شروع پرداخت');
    } finally {
      this.payingId.set(null);
    }
  }

  amount(value: number): string {
    return formatRial(value);
  }

  dueLabel(dueAt: string | null): string {
    return dueAt === null ? 'بدون سررسید' : 'سررسید: ' + formatDateJalali(dueAt);
  }
}
