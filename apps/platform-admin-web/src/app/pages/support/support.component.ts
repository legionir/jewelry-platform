import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { PlatformApiService } from '../../core/platform-api.service';
import type { SupportTicketView } from '../../core/platform-api.service';

/** تیکت‌های پشتیبانی سازمان جاری: یادداشت و رفع. */
@Component({
  selector: 'app-support',
  standalone: true,
  template: '<section class=\'page\'><h2>پشتیبانی</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '@if (notice() !== null) {<div class=\'alert-ok\'>{{ notice() }}</div>}' + '<div class=\'card\'><h3>تیکت‌های سازمان جاری</h3><button type=\'button\' class=\'btn-outline\' (click)=\'refresh()\'>به‌روزرسانی</button>' + '@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (tickets().length === 0) {<p class=\'muted\'>تیکتی یافت نشد.</p>} @else {<table class=\'tbl\'><thead><tr><th>موضوع</th><th>اولویت</th><th>وضعیت</th><th></th></tr></thead><tbody>@for (t of tickets(); track t.id) {<tr><td>{{ t.subject }}</td><td>{{ t.priority }}</td><td>{{ t.status }}</td><td><div class=\'form-row\'><input placeholder=\'یادداشت\' #noteInput /><button type=\'button\' class=\'btn-outline\' (click)=\'note(t.id, noteInput.value)\'>یادداشت</button><input placeholder=\'متن رفع\' #res /><button type=\'button\' class=\'btn-outline\' (click)=\'resolve(t.id, res.value)\'>رفع</button></div></td></tr>}</tbody></table>}</div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } .alert-ok { background: #eef7ec; border: 1px solid #9cc49a; color: #1d5c1d; border-radius: 6px; padding: 0.6rem; } '],
  host: { dir: 'rtl' },
})
export class SupportComponent implements OnInit {
  private readonly api = inject(PlatformApiService);

  readonly tickets = signal<SupportTicketView[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.tickets.set(await this.api.listTickets());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async note(id: string, text: string): Promise<void> {
    if (text.trim().length < 2) {
      this.error.set('متن یادداشت باید حداقل ۲ نویسه باشد.');
      return;
    }
    this.error.set(null);
    try {
      await this.api.noteTicket(id, text.trim());
      this.notice.set('یادداشت ثبت شد.');
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ثبت یادداشت');
    }
  }

  async resolve(id: string, text: string): Promise<void> {
    if (text.trim().length < 5) {
      this.error.set('متن رفع باید حداقل ۵ نویسه باشد.');
      return;
    }
    this.error.set(null);
    try {
      await this.api.resolveTicket(id, text.trim());
      this.notice.set('تیکت رفع شد.');
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای رفع تیکت');
    }
  }
}