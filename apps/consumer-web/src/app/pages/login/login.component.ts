import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AlertComponent, ButtonComponent, CardComponent, InputComponent, PageHeaderComponent, StackComponent } from '@jip/design-system-angular';
import { AuthService } from '../../core/auth.service';

/** صفحه ورود با شماره موبایل و کد یک‌بارمصرف. */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, InputComponent, PageHeaderComponent, RouterLink, StackComponent],
  template: `
    <div class="login-shell" dir="rtl">
      <main class="login-wrap">
      <div class="auth-stack">
        <div class="auth-brand">
          <span class="avatar-circle avatar-circle--lg" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" focusable="false"><path d="M12 1.5 21.5 9 12 22.5 2.5 9 12 1.5Z"/></svg></span>
          <span class="auth-brand__name">جواهریار</span>
          <span class="muted">خرید و استعلام جواهرات</span>
        </div>

        <jip-card class="login-card" padding="lg">
          <jip-page-header
            [level]="1"
            title="ورود | ثبت‌نام"
            [subtitle]="step() === 'phone' ? 'شماره موبایل خود را وارد کنید تا کد تأیید برایتان ارسال شود.' : 'کد تأیید ارسال‌شده به شماره موبایل خود را وارد کنید.'"
          ></jip-page-header>

          @if (error() !== null) {
            <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
          }

          @if (step() === 'phone') {
            <form (submit)="sendOtp($event)">
              <jip-stack direction="column" spacing="3">
                <jip-input
                  label="شماره موبایل"
                  name="phone"
                  type="tel"
                  inputmode="tel"
                  placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                  [value]="phone()"
                  [errorText]="fieldError()"
                (valueChange)="phone.set($event); fieldError.set('')"
                ></jip-input>
                <jip-button variant="primary" type="submit" [disabled]="busy()" [busy]="busy()">
                  {{ busy() ? 'در حال ارسال…' : 'دریافت کد تأیید' }}
                </jip-button>
              </jip-stack>
            </form>
          } @else {
            <form (submit)="confirmOtp($event)">
              <jip-stack direction="column" spacing="3">
                <jip-input
                  label="کد تأیید"
                  name="code"
                  inputmode="numeric"
                  [maxlength]="6"
                  placeholder="۱۲۳۴۵۶"
                  helperText="کد ۶ رقمی ارسال‌شده به پیامک را وارد کنید."
                  [value]="code()"
                  [errorText]="fieldError()"
                (valueChange)="code.set($event); fieldError.set('')"
                ></jip-input>
                @if (code() !== '') {
                  <p class="muted">کد در محیط توسعه خودکار پر شد.</p>
                }
                <jip-button variant="primary" type="submit" [disabled]="busy()" [busy]="busy()">
                  {{ busy() ? 'در حال بررسی…' : 'تأیید و ورود' }}
                </jip-button>
                <jip-button variant="ghost" size="sm" (clicked)="backToPhone()">ویرایش شماره</jip-button>
              </jip-stack>
            </form>
          }
        </jip-card>

        <a class="link" routerLink="/catalog">مشاهدهٔ کاتالوگ بدون ورود</a>
      </div>
      </main>
    <footer class="auth-footer">
      <div class="auth-footer__inner">
        <p class="auth-footer__copy">© ۱۴۰۵ پلتفرم جواهرات. تمامی حقوق محفوظ است.</p>
        <ul class="auth-footer__list">
          <li class="auth-footer__item">قوانین و مقررات</li>
          <li class="auth-footer__item">حریم خصوصی</li>
          <li class="auth-footer__item">پشتیبانی</li>
        </ul>
      </div>
    </footer>
    </div>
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
  /** خطای اعتبارسنجی زیر خود فیلد (مرجع v2: border-danger + متن خطای میدانی). */
  readonly fieldError = signal('');

  async sendOtp(event: Event): Promise<void> {
    event.preventDefault();
    const phone = this.phone().trim();
    if (phone.length < 10) {
      this.fieldError.set('شماره موبایل معتبر نیست.');
      this.error.set(null);
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.fieldError.set('');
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
      this.fieldError.set('کد باید ۶ رقم باشد.');
      this.error.set(null);
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.fieldError.set('');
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
    this.fieldError.set('');
  }
}
