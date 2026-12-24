import { Component, inject, signal } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PublicCatalogItem } from '../../core/retailer-api.service';

/**
 * صفحه ویترین خرده‌فروش: جست‌وجوی کاتالوگ عمومی محصولات.
 * فقط داده صریحا عمومی نمایش داده می‌شود.
 */
@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective],
  template: `
  <section class="page">
    <jip-page-header title="ویترین محصولات" subtitle="جست‌وجو در کاتالوگ عمومی محصولات (بدون اطلاعات خصوصی)."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <div class="form-row">
        <label>جست‌وجو <input #cq placeholder="نام یا SKU" /></label>
        <jip-button variant="primary" [disabled]="loading()" (clicked)="search(cq.value)">جست‌وجو</jip-button>
      </div>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (searched() && items().length === 0) {
        <jip-empty-state title="محصولی یافت نشد."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="family" let-it>{{ it.familyName ?? it.familyId ?? '—' }}</ng-template>
        </jip-table>
      }
    </jip-card>
  </section>
  `,
  host: { dir: 'rtl' },
})
export class CatalogComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  readonly columns: TableColumn[] = [
    { key: 'name', label: 'نام' },
    { key: 'sku', label: 'SKU' },
    { key: 'family', label: 'دسته' },
  ];
  readonly items = signal<PublicCatalogItem[]>([]);
  readonly loading = signal(false);
  readonly searched = signal(false);
  readonly error = signal<string | null>(null);
  ngOnInit(): void { void this.search(''); }
  async search(q: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.searchCatalog(q.trim()));
      this.searched.set(true);
    } catch (err) { this.error.set(err instanceof Error ? err.message : 'خطای جست‌وجو'); }
    finally { this.loading.set(false); }
  }
}
