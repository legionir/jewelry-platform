import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BillingApiService } from '../../core/billing-api.service';
import { ToastService } from '@jip/design-system-angular';

/** ساخت پلن جدید؛ در حالت ویرایش، مقادیر پلن موجود پیش‌پر می‌شود. */
@Component({
  selector: 'app-plan-form',
  standalone: true,
  template: '<section class=\'page\'><h2>پلن</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '<div class=\'card\'><div class=\'form-row\'><label>کد<input [value]=\'code()\' (input)=\'code.set($any($event.target).value)\' /></label><label>نام<input [value]=\'name()\' (input)=\'name.set($any($event.target).value)\' /></label><label>قیمت (ریال)<input inputmode=\'decimal\' [value]=\'price()\' (input)=\'price.set($any($event.target).value)\' /></label><label>دوره<select [value]=\'cycle()\' (change)=\'cycle.set($any($event.target).value)\'><option value=\'monthly\'>ماهانه</option><option value=\'yearly\'>سالانه</option></select></label><label>روز آزمایشی<input inputmode=\'numeric\' [value]=\'trial()\' (input)=\'trial.set($any($event.target).value)\' /></label></div><label>قابلیت‌ها (کاما جدا)<input placeholder=\'feature1,feature2\' [value]=\'features()\' (input)=\'features.set($any($event.target).value)\' /></label><button type=\'button\' class=\'btn-primary\' [disabled]=\'saving()\' (click)=\'save()\'>{{ saving() ? \'در حال ثبت…\' : \'ثبت پلن\' }}</button></div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } '],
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