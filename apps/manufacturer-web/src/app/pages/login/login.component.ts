import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AlertComponent, ButtonComponent, CardComponent, PageHeaderComponent } from '@jip/design-system-angular';
import { AuthService } from '../../core/auth.service';

/** صفحه ورود با شماره موبایل و کد یک‌بارمصرف. */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, PageHeaderComponent],
  template: `
    <main class="login-wrap" dir="rtl">
      <jip-card class="login-card" padding="lg">
        <jip-page-header [level]="1" title="ورود به سامانه" subtitle="شماره موبایل خود را وارد کنید تا کد تأیید برایتان ارسال شود."></jip-page-header>

        @if (error() !== null) {
          <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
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
            <jip-button variant="primary" type="submit" [disabled]="busy()">
              {{ busy() ? 'در حال ارسال…' : 'دریافت کد' }}
            </jip-button>
          </form>
        } @else {
          <form (submit)="confirmOtp($event)">
            <p class="muted">کد ۶ رقمی ارسال‌شده به {{ phone() }} را وارد کنید.</p>
            @if (code() !== '') {
              <p class="muted">کد در محیط توسعه خودکار پر شد.</p>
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
            <jip-button variant="primary" type="submit" [disabled]="busy()">
              {{ busy() ? 'در حال بررسی…' : 'ورود' }}
            </jip-button>
            <jip-button variant="ghost" size="sm" (clicked)="backToPhone()">تغییر شماره</jip-button>
          </form>
        }
      </jip-card>
    </main>
  `,
  styles: `
    .login-wrap {
      min-block-size: 100dvh;
      display: grid;
      place-items: center;
      padding: var(--space-4);
      background: var(--color-surface-sunken);
    }
    .login-card { display: block; inline-size: min(420px, 100%); }
    form { display: grid; gap: var(--space-3); }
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
