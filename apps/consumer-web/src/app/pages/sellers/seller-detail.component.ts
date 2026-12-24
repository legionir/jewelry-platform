import { Component, inject, signal } from '@angular/core';
import { AlertComponent, ButtonComponent, CardComponent, PageHeaderComponent, SpinnerComponent, CheckboxComponent, InputComponent, TextareaComponent } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { SellerProfileView } from '../../core/discovery-api.service';

/** جزئیات فروشنده عمومی + ثبت استعلام با رضایت صریح + علاقه‌مندی. */
@Component({
  selector: 'app-seller-detail',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, PageHeaderComponent, SpinnerComponent, CheckboxComponent, InputComponent, TextareaComponent],
  template: `
  <section class="page"><jip-page-header title="فروشنده"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (profile() !== null) {<jip-card><h3>{{ profile()?.displayName }}</h3><p class="muted">{{ profile()?.city }} — {{ profile()?.verified ? 'تأییدشده' : 'تأییدنشده' }}</p><p>{{ profile()?.bio }}</p><div class="chips">@for (c of profile()?.capabilities ?? []; track c) {<span class="chip">{{ c }}</span>}</div><jip-button variant="secondary" [disabled]="favBusy()" (clicked)="addFavorite()">افزودن به علاقه‌مندی‌ها</jip-button></jip-card>}@if (notice() !== null) {<jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>}<jip-card><h3>ثبت استعلام</h3><div class="form-row"><jip-input label="ارجاع آگهی (اختیاری)" name="seller-inquiry-listing" placeholder="SKU" [value]="listingRef()" (valueChange)="listingRef.set($event)"></jip-input><jip-input label="راه تماس" name="seller-inquiry-contact" placeholder="شماره تماس" [value]="contact()" (valueChange)="contact.set($event)"></jip-input></div><jip-textarea label="متن استعلام" name="seller-inquiry-message" [rows]="3" [value]="message()" (valueChange)="message.set($event)"></jip-textarea><jip-checkbox label="با تماس فروشنده موافقم" name="seller-inquiry-consent" [checked]="consent()" (checkedChange)="consent.set($event)"></jip-checkbox><jip-button variant="primary" [disabled]="sending()" (clicked)="submit()">{{ sending() ? 'در حال ثبت…' : 'ثبت استعلام' }}</jip-button></jip-card></section>
  `,
  styles: `
    .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .chip { border: 1px solid var(--color-border-strong); border-radius: var(--radius-full); padding: 0 var(--space-3); font-size: var(--font-size-xs); }
  `,
  host: { dir: 'rtl' },
})
export class SellerDetailComponent implements OnInit {
  private readonly api = inject(DiscoveryApiService);
  private readonly route = inject(ActivatedRoute);

  readonly profile = signal<SellerProfileView | null>(null);
  readonly loading = signal(false);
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
    this.error.set(null);
    try {
      this.profile.set(await this.api.getSeller(this.orgId()));
    } catch {
      this.error.set('فروشنده یافت نشد.');
    } finally {
      this.loading.set(false);
    }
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