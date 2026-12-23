import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

/** صفحه ورود با شماره موبایل و کد یک‌بارمصرف. */
@Component({
  selector: 'app-login',
  standalone: true,
  template: `
    <main class="login-wrap" dir="rtl">
      <section class="login-card">
        <h1>ورود به سامانه</h1>
        <p class="muted">شماره موبایل خود را وارد کنید تا کد تأیید برایتان ارسال شود.</p>

        @if (error() !== null) {
          <div class="alert-error" role="alert">{{ error() }}</div>
        }

        @if (step() === 'phone') {
          <form (submit)="sendOtp($event)">
            <label for="phone">شماره موبایل</label>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputmode="numeric"
              placeholder="09121234567"
              [value]="phone()"
              (input)="phone.set($any($event.target).value)"
              required
            />
            <button type="submit" class="btn-primary" [disabled]="busy()">
              {{ busy() ? 'در حال ارسال…' : 'دریافت کد' }}
            </button>
          </form>
        } @else {
          <form (submit)="confirmOtp($event)">
            <p class="muted">کد ۶ رقمی ارسال‌شده به {{ phone() }} را وارد کنید.</p>
            @if (code() !== '') {
              <p class="muted dev-hint">کد در محیط توسعه خودکار پر شد.</p>
            }
            <label for="code">کد تأیید</label>
            <input
              id="code"
              name="code"
              type="text"
              inputmode="numeric"
              maxlength="6"
              [value]="code()"
              (input)="code.set($any($event.target).value)"
              required
            />
            <button type="submit" class="btn-primary" [disabled]="busy()">
              {{ busy() ? 'در حال بررسی…' : 'ورود' }}
            </button>
            <button type="button" class="btn-link" (click)="backToPhone()">تغییر شماره</button>
          </form>
        }
      </section>
    </main>
  `,
  styles: `
    .login-wrap { min-height: 100vh; display: grid; place-items: center; background: #faf6ec; padding: 1rem; }
    .login-card { width: min(420px, 100%); background: #fffdf7; border: 1px solid #e3d9c2; border-radius: 12px; padding: 1.5rem; display: grid; gap: 0.75rem; }
    h1 { margin: 0; font-size: 1.25rem; }
    .muted { margin: 0; color: #6b6250; font-size: 0.9rem; }
    form { display: grid; gap: 0.6rem; }
    label { font-size: 0.85rem; color: #4a4335; }
    input { padding: 0.6rem 0.75rem; border: 1px solid #d8cdb4; border-radius: 8px; font-size: 1rem; }
    .btn-primary { padding: 0.65rem 1rem; border: 0; border-radius: 8px; background: #8a6d1f; color: #fff; font-size: 0.95rem; cursor: pointer; }
    .btn-primary:disabled { opacity: 0.6; cursor: default; }
    .btn-link { background: none; border: 0; color: #8a6d1f; cursor: pointer; font-size: 0.85rem; }
    .alert-error { background: #fdecea; border: 1px solid #f5c2bd; color: #8a1c12; padding: 0.5rem 0.75rem; border-radius: 8px; font-size: 0.85rem; }
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly step = signal<'phone' | 'code'>('phone');
  readonly phone = signal('');
  readonly code = signal('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async sendOtp(event: Event): Promise<void> {
    event.preventDefault();
    const phone = this.phone().trim();
    if (phone.length < 10) {
      this.error.set('شماره موبایل معتبر نیست.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const devCode = await this.auth.requestOtp(phone);
      // محیط dev: کد برگشتی را خودکار در ورودی کد بگذار تا ورود بدون پیامک ممکن باشد.
      if (devCode !== null) {
        this.code.set(devCode);
      }
      this.step.set('code');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطا در ارسال کد');
    } finally {
      this.busy.set(false);
    }
  }

  async confirmOtp(event: Event): Promise<void> {
    event.preventDefault();
    const code = this.code().trim();
    if (!/^\d{6}$/.test(code)) {
      this.error.set('کد باید ۶ رقم باشد.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.verifyOtp(this.phone().trim(), code);
      await this.router.navigateByUrl('/dashboard');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'کد نامعتبر است');
    } finally {
      this.busy.set(false);
    }
  }

  backToPhone(): void {
    this.step.set('phone');
    this.code.set('');
    this.error.set(null);
  }
}
