import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  CheckboxComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  StackComponent,
  TextareaComponent,
} from '@jip/design-system-angular';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { SellerProfileView } from '../../core/discovery-api.service';

/** جزئیات فروشنده عمومی + ثبت استعلام با رضایت صریح + علاقه‌مندی. */
@Component({
  selector: 'app-seller-detail',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    CheckboxComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    RouterLink,
    StackComponent,
    TextareaComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <div>
        <div class="muted">فروشندگان / {{ profile()?.displayName ?? '—' }}</div>
        <a class="link back-link" routerLink="/sellers">← بازگشت به فروشندگان</a>
      </div>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }
      @if (notice() !== null) {
        <jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>
      }

      @if (loading()) {
        <jip-loading-state label="در حال بارگذاری پروفایل فروشنده…"></jip-loading-state>
      } @else if (profile(); as p) {
        <jip-card padding="lg">
          <div class="row-between">
            <div class="seller-card__head">
              <span class="avatar-circle avatar-circle--lg" aria-hidden="true">{{ initial(p.displayName) }}</span>
              <div>
                <div class="chips">
                  <h1>{{ p.displayName }}</h1>
                  <span class="muted">{{ p.city }}</span>
                  @if (p.verified) {
                    <jip-badge variant="success" label="تأییدشده"></jip-badge>
                  }
                </div>
                <div class="chips">
                  @for (c of p.capabilities; track c) {
                    <span class="chip">{{ c }}</span>
                  }
                  @if (p.capabilities.length === 0) {
                    <span class="chip">—</span>
                  }
                </div>
              </div>
            </div>
            <jip-button variant="primary" (clicked)="scrollToInquiry()">ثبت استعلام</jip-button>
          </div>
        </jip-card>

        <jip-card padding="lg">
          <h2 class="section-title">اطلاعات فروشگاه</h2>
          <dl class="details">
            <div class="row">
              <dt>شهر</dt>
              <dd>{{ p.city }}</dd>
            </div>
            <div class="row">
              <dt>قابلیت‌ها</dt>
              <dd>{{ p.capabilities.length > 0 ? p.capabilities.join(' • ') : '—' }}</dd>
            </div>
            <div class="row">
              <dt>درباره</dt>
              <dd>{{ p.bio.length > 0 ? p.bio : '—' }}</dd>
            </div>
          </dl>
        </jip-card>

        <jip-alert variant="info" message="با ثبت استعلام، درخواست شما به فروشنده ارسال می‌شود."></jip-alert>

        <jip-card padding="lg" id="inquiry-form">
          <h2 class="section-title">ثبت استعلام</h2>
          <jip-stack direction="column" spacing="3">
            <jip-form-row>
              <jip-input
                label="ارجاع آگهی (اختیاری)"
                name="seller-inquiry-listing"
                placeholder="SKU"
                [value]="listingRef()"
                (valueChange)="listingRef.set($event)"
              ></jip-input>
              <jip-input
                label="راه تماس"
                name="seller-inquiry-contact"
                placeholder="شماره تماس"
                [value]="contact()"
                (valueChange)="contact.set($event)"
              ></jip-input>
            </jip-form-row>
            <jip-textarea
              label="متن استعلام"
              name="seller-inquiry-message"
              [rows]="3"
              [value]="message()"
              (valueChange)="message.set($event)"
            ></jip-textarea>
            <jip-checkbox
              label="با تماس فروشنده موافقم"
              name="seller-inquiry-consent"
              [checked]="consent()"
              (checkedChange)="consent.set($event)"
            ></jip-checkbox>
            <div class="actions">
              <jip-button variant="primary" [disabled]="sending()" (clicked)="submit()">
                {{ sending() ? 'در حال ثبت…' : 'ثبت استعلام' }}
              </jip-button>
              <jip-button variant="secondary" [disabled]="favBusy()" (clicked)="addFavorite()">
                افزودن به علاقه‌مندی‌ها
              </jip-button>
            </div>
          </jip-stack>
        </jip-card>
      } @else if (notFound()) {
        <jip-empty-state
          title="فروشنده‌ای یافت نشد"
          description="ممکن است این فروشنده غیرفعال شده یا آدرس آن تغییر کرده باشد."
          actionLabel="مشاهده لیست فروشندگان"
          (action)="goSellers()"
        ></jip-empty-state>
      }
    </section>
  `,
  host: { dir: 'rtl' },
})
export class SellerDetailComponent implements OnInit {
  private readonly api = inject(DiscoveryApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly profile = signal<SellerProfileView | null>(null);
  readonly loading = signal(false);
  readonly notFound = signal(false);
  readonly sending = signal(false);
  readonly favBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly listingRef = signal('');
  readonly message = signal('');
  readonly contact = signal('');
  readonly consent = signal(false);

  orgId(): string {
    const v = this.route.snapshot.paramMap.get('orgId');
    return v === null ? '' : v;
  }

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(null);
    try {
      this.profile.set(await this.api.getSeller(this.orgId()));
    } catch {
      this.notFound.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  goSellers(): void {
    void this.router.navigate(['/sellers']);
  }

  scrollToInquiry(): void {
    if (typeof document !== 'undefined') {
      const form = document.getElementById('inquiry-form');
      if (form !== null) {
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  initial(name: string): string {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed.slice(0, 1) : '—';
  }

  async addFavorite(): Promise<void> {
    this.favBusy.set(true);
    this.error.set(null);
    try {
      await this.api.addFavorite('seller', this.orgId());
      this.notice.set('به علاقه‌مندی‌ها اضافه شد.');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای علاقه‌مندی');
    } finally {
      this.favBusy.set(false);
    }
  }

  async submit(): Promise<void> {
    if (this.message().trim().length < 2) {
      this.error.set('متن استعلام باید حداقل ۲ نویسه باشد.');
      return;
    }
    if (this.contact().trim().length < 2) {
      this.error.set('راه تماس الزامی است.');
      return;
    }
    if (this.consent() === false) {
      this.error.set('ثبت استعلام نیازمند موافقت با تماس است.');
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    try {
      await this.api.createInquiry({
        sellerOrganizationId: this.orgId(),
        listingRef: this.listingRef(),
        message: this.message().trim(),
        contact: this.contact().trim(),
        consentGiven: true,
      });
      this.notice.set('استعلام با موفقیت ثبت شد.');
      this.message.set('');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ثبت استعلام');
    } finally {
      this.sending.set(false);
    }
  }
}
