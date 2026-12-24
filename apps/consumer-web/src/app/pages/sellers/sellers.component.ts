import { Component, inject, signal } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, InputComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { SellerProfileView } from '../../core/discovery-api.service';

/** فهرست فروشندگان عمومی با جست‌وجو بر اساس نام/شهر/قابلیت. */
@Component({
  selector: 'app-sellers',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, InputComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective],
  template: `
  <section class="page"><jip-page-header title="فروشندگان" subtitle="جست‌وجوی فروشندگان بر اساس نام، شهر و قابلیت. فقط اطلاعات عمومی نمایش داده می‌شود."></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}<jip-card><div class="form-row"><jip-input label="جست‌وجو" name="seller-q" placeholder="نام فروشنده" [value]="q()" (valueChange)="onQ($event)"></jip-input><jip-input label="شهر" name="seller-city" placeholder="تهران" [value]="city()" (valueChange)="onCity($event)"></jip-input><jip-input label="قابلیت" name="seller-capability" placeholder="ساخت" [value]="capability()" (valueChange)="onCapability($event)"></jip-input><jip-button variant="primary" (clicked)="search()">جست‌وجو</jip-button></div></jip-card><jip-card><h3>نتایج ({{ total() }})</h3>@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (items().length === 0) {
        <jip-empty-state title="فروشنده‌ای یافت نشد."></jip-empty-state>} @else {<jip-table [columns]="columns" [rows]="items()">
  <ng-template jipCell="verified" let-s>{{ s.verified ? 'تأییدشده' : '—' }}</ng-template>
  <ng-template jipCell="actions" let-s><jip-button variant="secondary" (clicked)="open(s.organizationId)">مشاهده</jip-button></ng-template>
</jip-table>}</jip-card></section>
  `,
  host: { dir: 'rtl' },
})
export class SellersComponent implements OnInit {
  private readonly api = inject(DiscoveryApiService);
  private readonly router = inject(Router);

  readonly q = signal('');
  readonly city = signal('');
  readonly capability = signal('');
  readonly columns: TableColumn[] = [
    { key: 'name', label: 'نام' },
    { key: 'city', label: 'شهر' },
    { key: 'verified', label: 'تأیید' },
    { key: 'actions', label: '' },
  ];
  readonly items = signal<SellerProfileView[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.search();
  }

  onQ(value: string): void {
    this.q.set(value);
  }

  onCity(value: string): void {
    this.city.set(value);
  }

  onCapability(value: string): void {
    this.capability.set(value);
  }

  open(orgId: string): void {
    void this.router.navigate(['/sellers', orgId]);
  }

  async search(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await this.api.searchSellers({ q: this.q(), city: this.city(), capability: this.capability(), limit: 50, offset: 0 });
      this.items.set(result.items);
      this.total.set(result.total);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }
}