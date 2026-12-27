import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  CheckboxComponent,
  FormRowComponent,
  InputComponent,
  PageHeaderComponent,
} from '@jip/design-system-angular';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { BillingApiService } from '../../core/billing-api.service';
import type { Subscription } from '../../core/billing-api.service';
import { subscriptionStatus } from '../status-labels';

/** یافتن اشتراک سازمان + ساخت اشتراک جدید. */
@Component({
  selector: 'app-subscriptions-list',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    CheckboxComponent,
    FormRowComponent,
    InputComponent,
    PageHeaderComponent,
  ],
  template: `
    <section class="page">
      <jip-page-header title="اشتراک‌ها" subtitle="یافتن اشتراک سازمان و ساخت اشتراک جدید"></jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }

      <div class="grid2">
        <jip-card padding="lg">
          <h3 class="section-title">یافتن اشتراک سازمان</h3>
          <jip-form-row>
            <jip-input label="شناسه سازمان" name="orgId" placeholder="org-..." [value]="orgId()" (valueChange)="orgId.set($event)"></jip-input>
            <jip-button variant="secondary" [disabled]="lookingUp()" (clicked)="lookup()">یافتن</jip-button>
          </jip-form-row>
          @if (sub(); as s) {
            <div class="actions">
              <span class="muted">وضعیت:</span>
              <jip-badge [variant]="status(s.status).tone" [label]="status(s.status).label"></jip-badge>
              <jip-button variant="secondary" size="sm" (clicked)="openDetail()">جزئیات</jip-button>
            </div>
          } @else if (lookedUp()) {
            <jip-alert variant="info" message="اشتراکی برای این سازمان یافت نشد."></jip-alert>
          }
        </jip-card>

        <jip-card padding="lg">
          <h3 class="section-title">ساخت اشتراک</h3>
          <jip-form-row>
            <jip-input label="شناسه سازمان" name="newOrg" placeholder="org-..." [value]="newOrg()" (valueChange)="newOrg.set($event)"></jip-input>
            <jip-input label="شناسه پلن" name="newPlan" placeholder="uuid پلن" [value]="newPlan()" (valueChange)="newPlan.set($event)"></jip-input>
            <jip-checkbox label="شروع آزمایشی" name="trial" [checked]="trial()" (checkedChange)="trial.set($event)"></jip-checkbox>
            <jip-button variant="primary" [disabled]="saving()" (clicked)="create()">{{ saving() ? 'در حال ساخت…' : 'ساخت' }}</jip-button>
          </jip-form-row>
        </jip-card>
      </div>
    </section>
  `,
  host: { dir: 'rtl' },
})
export class SubscriptionsListComponent implements OnInit {
  private readonly api = inject(BillingApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly orgId = signal(this.auth.organizationId() ?? '');
  readonly newOrg = signal('');
  readonly newPlan = signal('');
  readonly trial = signal(false);
  readonly sub = signal<Subscription | null>(null);
  readonly lookedUp = signal(false);
  readonly lookingUp = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    if (this.orgId().trim().length > 0) {
      void this.lookup();
    }
  }

  status(status: string) {
    return subscriptionStatus(status);
  }

  openDetail(): void {
    void this.router.navigate(['/subscriptions', this.orgId().trim()]);
  }

  async lookup(): Promise<void> {
    if (this.orgId().trim().length === 0) {
      this.error.set('شناسه سازمان الزامی است.');
      return;
    }
    this.lookingUp.set(true);
    this.error.set(null);
    try {
      this.sub.set(await this.api.getSubscription(this.orgId().trim()));
      this.lookedUp.set(true);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.lookingUp.set(false);
    }
  }

  async create(): Promise<void> {
    if (this.newOrg().trim().length === 0) {
      this.error.set('شناسه سازمان الزامی است.');
      return;
    }
    if (this.newPlan().trim().length === 0) {
      this.error.set('شناسه پلن الزامی است.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.api.createSubscription(this.newOrg().trim(), this.newPlan().trim(), this.trial());
      void this.router.navigate(['/subscriptions', this.newOrg().trim()]);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ساخت اشتراک');
    } finally {
      this.saving.set(false);
    }
  }
}
