import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BillingApiService } from '../../core/billing-api.service';
import { AlertComponent, ButtonComponent, CardComponent, PageHeaderComponent, ToastService, InputComponent, SelectComponent, FormRowComponent } from '@jip/design-system-angular';

/** ساخت پلن جدید؛ در حالت ویرایش، مقادیر پلن موجود پیش‌پر می‌شود. */
@Component({
  selector: 'app-plan-form',
  standalone: true,
  imports: [ AlertComponent, ButtonComponent, CardComponent, PageHeaderComponent, InputComponent, SelectComponent, FormRowComponent ],
  template: `
  <section class="page"><jip-page-header title="پلن"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}<jip-card><jip-form-row><jip-input label="کد" name="code" [value]="code()" (valueChange)="code.set($event)"></jip-input><jip-input label="نام" name="name" [value]="name()" (valueChange)="name.set($event)"></jip-input><jip-input label="قیمت (ریال)" name="price" inputmode="decimal" [value]="price()" (valueChange)="price.set($event)"></jip-input><jip-select label="دوره" name="cycle" [options]="cycleOptions" [value]="cycle()" (valueChange)="cycle.set($event)"></jip-select><jip-input label="روز آزمایشی" name="trial" inputmode="numeric" [value]="trial()" (valueChange)="trial.set($event)"></jip-input></jip-form-row><jip-input label="قابلیت‌ها (کاما جدا)" name="features" placeholder="feature1,feature2" [value]="features()" (valueChange)="features.set($event)"></jip-input><jip-button variant="primary" [disabled]='saving()' (clicked)='save()'>{{ saving() ? 'در حال ثبت…' : 'ثبت پلن' }}</jip-button></jip-card></section>
  `,
  host: { dir: 'rtl' },
})
export class PlanFormComponent implements OnInit {
  private readonly api = inject(BillingApiService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly code = signal('');
  readonly name = signal('');
  readonly price = signal('');
  readonly cycle = signal('monthly');
  readonly cycleOptions = [
    { value: 'monthly', label: 'ماهانه' },
    { value: 'yearly', label: 'سالانه' },
  ];
  readonly trial = signal('0');
  readonly features = signal('');
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (id === null) {
      return;
    }
    try {
      const plan = await this.api.getPlan(id);
      this.code.set(plan.code);
      this.name.set(plan.name);
      this.price.set(String(plan.priceRial));
      this.cycle.set(plan.billingCycle);
      this.trial.set(String(plan.trialDays));
      this.features.set(plan.features.join(','));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری پلن');
    }
  }

  async save(): Promise<void> {
    const priceRial = Number(this.price());
    if (this.code().trim().length < 2) {
      this.error.set('کد پلن باید حداقل ۲ نویسه باشد.');
      return;
    }
    if (this.name().trim().length < 2) {
      this.error.set('نام پلن باید حداقل ۲ نویسه باشد.');
      return;
    }
    if (Number.isInteger(priceRial) === false) {
      this.error.set('قیمت باید عدد صحیح باشد.');
      return;
    }
    if (priceRial < 0) {
      this.error.set('قیمت نمی‌تواند منفی باشد.');
      return;
    }
    const cycle = this.cycle();
    if (cycle !== 'monthly') {
      if (cycle !== 'yearly') {
        this.error.set('دوره نامعتبر است.');
        return;
      }
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      const feats = this.features().split(',').map((f) => f.trim()).filter((f) => f.length > 0);
      await this.api.createPlan({
        code: this.code().trim(),
        name: this.name().trim(),
        priceRial: priceRial,
        billingCycle: cycle === 'yearly' ? 'yearly' : 'monthly',
        trialDays: Number(this.trial()) || 0,
        features: feats,
      });
      this.toast.success('پلن با موفقیت ثبت شد.');
      void this.router.navigate(['/plans']);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت پلن';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.saving.set(false);
    }
  }
}