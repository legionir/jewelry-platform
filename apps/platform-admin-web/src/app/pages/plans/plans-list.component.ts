import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { BillingApiService } from '../../core/billing-api.service';
import type { Plan } from '../../core/billing-api.service';

/** فهرست پلن‌های اشتراک + ساخت پلن جدید. */
@Component({
  selector: 'app-plans-list',
  standalone: true,
  template: '<section class=\'page\'><h2>پلن‌ها</h2>' + '<div class=\'card\'><div class=\'form-row\'><button type=\'button\' class=\'btn-primary\' (click)=\'goNew()\'>پلن جدید</button><button type=\'button\' class=\'btn-outline\' (click)=\'refresh()\'>به‌روزرسانی</button></div></div>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '<div class=\'card\'>@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (plans().length === 0) {<p class=\'muted\'>پلنی ثبت نشده است.</p>} @else {<table class=\'tbl\'><thead><tr><th>کد</th><th>نام</th><th>قیمت (ریال)</th><th>دوره</th><th>وضعیت</th><th></th></tr></thead><tbody>@for (p of plans(); track p.id) {<tr><td class=\'mono\'>{{ p.code }}</td><td>{{ p.name }}</td><td>{{ p.priceRial }}</td><td>{{ p.billingCycle === \'monthly\' ? \'ماهانه\' : \'سالانه\' }}</td><td>{{ p.isActive ? \'فعال\' : \'غیرفعال\' }}</td><td><button type=\'button\' class=\'btn-outline\' (click)=\'goEdit(p.id)\'>مشاهده</button></td></tr>}</tbody></table>}</div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } '],
  host: { dir: 'rtl' },
})
export class PlansListComponent implements OnInit {
  private readonly api = inject(BillingApiService);
  private readonly router = inject(Router);

  readonly plans = signal<Plan[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  goNew(): void {
    void this.router.navigate(['/plans/new']);
  }

  goEdit(id: string): void {
    void this.router.navigate(['/plans', id, 'edit']);
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.plans.set(await this.api.listPlans());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }
}