import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { SellerProfileView } from '../../core/discovery-api.service';

/** جزئیات فروشنده عمومی + ثبت استعلام با رضایت صریح + علاقه‌مندی. */
@Component({
  selector: 'app-seller-detail',
  standalone: true,
  template: '<section class=\'page\'><h2>فروشنده</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (profile() !== null) {<div class=\'card\'><h3>{{ profile()?.displayName }}</h3><p class=\'muted\'>{{ profile()?.city }} — {{ profile()?.verified ? \'تأییدشده\' : \'تأییدنشده\' }}</p><p>{{ profile()?.bio }}</p><div class=\'chips\'>@for (c of profile()?.capabilities ?? []; track c) {<span class=\'chip\'>{{ c }}</span>}</div><button type=\'button\' class=\'btn-outline\' [disabled]=\'favBusy()\' (click)=\'addFavorite()\'>افزودن به علاقه‌مندی‌ها</button></div>}' + '@if (notice() !== null) {<div class=\'alert-ok\'>{{ notice() }}</div>}' + '<div class=\'card\'><h3>ثبت استعلام</h3><div class=\'form-row\'><label>ارجاع آگهی (اختیاری)<input placeholder=\'SKU\' [value]=\'listingRef()\' (input)=\'listingRef.set($any($event.target).value)\' /></label><label>راه تماس<input placeholder=\'شماره تماس\' [value]=\'contact()\' (input)=\'contact.set($any($event.target).value)\' /></label></div><label>متن استعلام<textarea rows=\'3\' [value]=\'message()\' (input)=\'message.set($any($event.target).value)\'></textarea></label><label><input type=\'checkbox\' [checked]=\'consent()\' (change)=\'consent.set($any($event.target).checked)\' /> با تماس فروشنده موافقم</label><button type=\'button\' class=\'btn-primary\' [disabled]=\'sending()\' (click)=\'submit()\'>{{ sending() ? \'در حال ثبت…\' : \'ثبت استعلام\' }}</button></div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, textarea { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } .alert-ok { background: #eef7ec; border: 1px solid #9cc49a; color: #1d5c1d; border-radius: 6px; padding: 0.6rem; } .chips { display: flex; flex-wrap: wrap; gap: 0.3rem; } .chip { border: 1px solid #cbbf9f; border-radius: 999px; padding: 0.1rem 0.6rem; font-size: 0.8rem; } '],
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