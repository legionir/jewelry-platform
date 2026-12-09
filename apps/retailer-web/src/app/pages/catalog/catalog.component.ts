import { Component, inject, signal } from '@angular/core';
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
  template: `
  <section class="page">
    <h2>ویترین محصولات</h2>
    <p class="page-desc">جست‌وجو در کاتالوگ عمومی محصولات (بدون اطلاعات خصوصی).</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <div class="form-row">
        <label>جست‌وجو <input #cq placeholder="نام یا SKU" /></label>
        <button type="button" class="btn-primary" [disabled]="loading()" (click)="search(cq.value)">جست‌وجو</button>
      </div>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (searched() && items().length === 0) {
        <p class="muted">محصولی یافت نشد.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>نام</th><th>SKU</th><th>دسته</th></tr></thead>
          <tbody>
            @for (it of items(); track it.sku) {
              <tr>
                <td>{{ it.name }}</td>
                <td>{{ it.sku }}</td>
                <td>{{ it.familyName ?? it.familyId ?? '—' }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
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
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
.lines { margin: 0; padding-inline-start: 1.2rem; }
.total { font-weight: 700; }
  `,
  host: { dir: 'rtl' },
})
export class CatalogComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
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
