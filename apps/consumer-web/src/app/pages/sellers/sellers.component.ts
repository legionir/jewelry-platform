import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { SellerProfileView } from '../../core/discovery-api.service';

/** فهرست فروشندگان عمومی با جست‌وجو بر اساس نام/شهر/قابلیت. */
@Component({
  selector: 'app-sellers',
  standalone: true,
  template: '<section class=\'page\'><h2>فروشندگان</h2><p class=\'muted\'>جست‌وجوی فروشندگان بر اساس نام، شهر و قابلیت. فقط اطلاعات عمومی نمایش داده می‌شود.</p>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '<div class=\'card\'><div class=\'form-row\'><label>جست‌وجو<input placeholder=\'نام فروشنده\' [value]=\'q()\' (input)=\'onQ($any($event.target).value)\' /></label><label>شهر<input placeholder=\'تهران\' [value]=\'city()\' (input)=\'onCity($any($event.target).value)\' /></label><label>قابلیت<input placeholder=\'ساخت\' [value]=\'capability()\' (input)=\'onCapability($any($event.target).value)\' /></label><button type=\'button\' class=\'btn-primary\' (click)=\'search()\'>جست‌وجو</button></div></div>' + '<div class=\'card\'><h3>نتایج ({{ total() }})</h3>@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (items().length === 0) {<p class=\'muted\'>فروشنده‌ای یافت نشد.</p>} @else {<table class=\'tbl\'><thead><tr><th>نام</th><th>شهر</th><th>تأیید</th><th></th></tr></thead><tbody>@for (s of items(); track s.organizationId) {<tr><td>{{ s.displayName }}</td><td>{{ s.city }}</td><td>{{ s.verified ? \'تأییدشده\' : \'—\' }}</td><td><button type=\'button\' class=\'btn-outline\' (click)=\'open(s.organizationId)\'>مشاهده</button></td></tr>}</tbody></table>}</div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } .alert-ok { background: #eef7ec; border: 1px solid #9cc49a; color: #1d5c1d; border-radius: 6px; padding: 0.6rem; } '],
  host: { dir: 'rtl' },
})
export class SellersComponent implements OnInit {
  private readonly api = inject(DiscoveryApiService);
  private readonly router = inject(Router);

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