import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { KeifiApiService } from '../../core/keifi-api.service';
import { ToastService } from '@jip/design-system-angular';
import type { TradeTemplate } from '../../core/keifi-api.service';

/**
 * صفحه قالب‌های معامله کیفی: قالب صنفی قابل تنظیم بدون fork کردن هسته.
 * توافق بدون تحویل تأییدشده، موجودی فیزیکی را تغییر نمی‌دهد.
 */
@Component({
  selector: 'app-trade-templates',
  standalone: true,
  template: `
  <section class="page">
    <h2>قالب‌های معامله</h2>
    <p class="page-desc">قالب‌های صنفی معاملات کیفی؛ هر معامله از یک قالب فعال ساخته می‌شود.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>قالب جدید</h3>
      <div class="form-row">
        <label>کد <input #tcode placeholder="GOLD-BUY" /></label>
        <label>عنوان <input #ttitle placeholder="خرید طلا" /></label>
        <button type="button" class="btn-primary" [disabled]="creating()" (click)="create(tcode.value, ttitle.value)">ثبت قالب</button>
      </div>
    </div>
    <div class="card">
      <h3>فهرست قالب‌ها</h3>
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">قالب فعالی تعریف نشده است.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>کد</th><th>عنوان</th><th>فعال</th></tr></thead>
          <tbody>
            @for (t of items(); track t.id) {
              <tr>
                <td>{{ t.code }}</td>
                <td>{{ t.title }}</td>
                <td>{{ t.active ? 'بله' : 'خیر' }}</td>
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
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
  `,
  host: { dir: 'rtl' },
})
export class TradeTemplatesComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly toast = inject(ToastService);

  readonly items = signal<TradeTemplate[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listTemplates());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async create(code: string, title: string): Promise<void> {
    if (code.trim().length === 0 || title.trim().length === 0) {
      this.error.set('کد و عنوان الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createTemplate({ code: code.trim(), title: title.trim() });
      this.toast.success('قالب با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }
}
