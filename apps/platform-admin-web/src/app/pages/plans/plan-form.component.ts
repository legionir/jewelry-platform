import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { InputComponent } from '@jip/design-system-angular';
import { SelectComponent } from '@jip/design-system-angular';
import { ButtonComponent } from '@jip/design-system-angular';
import { AlertComponent } from '@jip/design-system-angular';
import { BillingApiService, Plan, CreatePlanInput } from '../../../core/billing-api.service';

@Component({
  selector: 'app-plan-form',
  standalone: true,
  imports: [CommonModule, RouterLink, InputComponent, SelectComponent, ButtonComponent, AlertComponent],
  templateUrl: './plan-form.component.html',
  styleUrl: './plan-form.component.scss',
  host: { dir: 'rtl' },
})
export class PlanFormComponent {
  private readonly api = inject(BillingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly plan = signal<Plan | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly isEdit = computed(() => this.plan() !== null);

  readonly billingCycles = [
    { value: 'monthly', label: 'ماهانه' },
    { value: 'yearly', label: 'سالانه' },
  ];

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      try {
        const p = await firstValueFrom(this.api.getPlan(id));
        this.plan(p);
      } catch {
        this.error('خطا در بارگذاری اطلاعات پلن');
      }
    }
    this.loading(false);
  }

  readonly form = signal<CreatePlanInput>({
    code: '',
    name: '',
    priceRial: 0,
    billingCycle: 'monthly',
    trialDays: 0,
    features: [],
    limits: {},
  });

  onCodeChange(value: string): void {
    this.form.update((f) => ({ ...f, code: value }));
  }

  onNameChange(value: string): void {
    this.form.update((f) => ({ ...f, name: value }));
  }

  onPriceChange(value: string): void {
    this.form.update((f) => ({ ...f, priceRial: Number(value) || 0 }));
  }

  onCycleChange(value: string): void {
    this.form.update((f) => ({ ...f, billingCycle: value as 'monthly' | 'yearly' }));
  }

  onTrialDaysChange(value: string): void {
    this.form.update((f) => ({ ...f, trialDays: Number(value) || 0 }));
  }

  onFeaturesChange(value: string): void {
    const features = value.split(',').map((s) => s.trim()).filter((s) => s.length > 0);
    this.form.update((f) => ({ ...f, features }));
  }

  async onSubmit(): Promise<void> {
    this.saving(true);
    this.error(null);
    try {
      const input: CreatePlanInput = { ...this.form() };
      if (this.isEdit() && this.plan()?.id) {
        // Edit path: backend supports create; UI sends create command for the plan code
        await firstValueFrom(this.api.createPlan(input));
      } else {
        await firstValueFrom(this.api.createPlan(input));
      }
      this.router.navigate(['/plans']);
    } catch {
      this.error('خطا در ذخیره پلن');
    } finally {
      this.saving(false);
    }
  }

  onCancel(): void {
    this.router.navigate(['/plans']);
  }
}
