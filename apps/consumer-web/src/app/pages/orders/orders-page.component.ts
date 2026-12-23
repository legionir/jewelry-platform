import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import type { OnInit } from '@angular/core';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, SpinnerComponent } from '@jip/design-system-angular';
import { ConsumerOrdersApiService } from '../../core/consumer-orders-api.service';
import type { ConsumerOrder } from '../../core/consumer-orders-api.service';

const STATUS_LABELS: Record<ConsumerOrder['status'], string> = {
  pending_payment: 'در انتظار پرداخت',
  paid: 'پرداخت‌شده',
  fulfilled: 'تحویل‌شده',
  cancelled: 'لغوشده',
};

@Component({
  selector: 'app-orders-page',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, DatePipe, EmptyStateComponent, SpinnerComponent],
  template: `
    <section class="page" dir="rtl">
      <header class="page-header"><div><h2>سفارش‌های من</h2><p class="muted">وضعیت سفارش‌ها و پرداخت‌های شما</p></div><jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button></header>
      @if (error() !== null) { <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert> }
      @if (loading()) { <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری سفارش‌ها…"></jip-spinner></div> }
      @else if (orders().length === 0) { <jip-empty-state title="هنوز سفارشی ثبت نشده است." description="پس از ثبت سفارش، وضعیت و مبلغ آن را در این صفحه می‌بینید."></jip-empty-state> }
      @else {
        <div class="orders-list">
          @for (order of orders(); track order.id) {
            <jip-card>
              <article class="order-card">
                <header class="order-heading"><div><h3>سفارش {{ order.number }}</h3><span class="muted">{{ order.createdAt | date:'mediumDate' }}</span></div><span class="status" [class.pending]="order.status === 'pending_payment'">{{ statusLabel(order.status) }}</span></header>
                <ul class="items">@for (item of order.items; track $index) { <li><span>{{ item.name }} × {{ item.quantity }}</span><strong>{{ money(item.lineTotalRial) }} ریال</strong></li> }</ul>
                <div class="total"><span>جمع کل</span><strong>{{ money(order.totalRial) }} ریال</strong></div>
                @if (order.status === 'pending_payment') {
                  <div class="payment-box">
                    <p>پرداخت آنلاین در این نسخه غیرفعال است؛ تا اتصال و اعتبارسنجی درگاه معتبر، کد پیگیری به‌تنهایی پرداخت را تأیید نمی‌کند.</p>
                    <jip-button variant="secondary" [disabled]="true">پرداخت پس از اتصال درگاه فعال می‌شود</jip-button>
                  </div>
                }
              </article>
            </jip-card>
          }
        </div>
      }
    </section>
  `,
  styleUrl: './orders-page.component.scss',
})
export class OrdersPageComponent implements OnInit {
  private readonly api = inject(ConsumerOrdersApiService);
  readonly orders = signal<ConsumerOrder[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void { void this.refresh(); }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try { this.orders.set(await this.api.list()); }
    catch (err) { this.error.set(err instanceof Error ? err.message : 'بارگذاری سفارش‌ها ناموفق بود.'); }
    finally { this.loading.set(false); }
  }

  statusLabel(status: ConsumerOrder['status']): string { return STATUS_LABELS[status]; }
  money(amount: string): string { return new Intl.NumberFormat('fa-IR').format(BigInt(amount)); }
}
