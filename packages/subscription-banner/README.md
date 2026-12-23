# @jip/subscription-banner

بنر وضعیت اشتراک سازمان (trial در شرف پایان، مهلت پرداخت، منقضی/معلق) به‌همراه جریان تمدید
(فهرست فاکتورهای پرداختنی و شروع پرداخت) برای اپ‌های صنفی JIP.

- `subscription-notice.ts`: منطق خالص ارزیابی وضعیت و ساخت متن بنر (بدون وابستگی به Angular).
- `subscription-api.ts`: کلاینت fetch برای `GET /organizations/:id/subscription`، `GET /invoices` و `POST /invoices/:id/pay`.
- `subscription-inactive.store.ts`: فروشگاه سیگنال برای پاسخ 403 با کد `SUBSCRIPTION_INACTIVE`.
- `subscription-banner.component.ts`: کامپوننت `<jip-subscription-banner />` (Angular standalone).

## استفاده

در `app.config.ts` هر اپ:

```ts
providers: [
  { provide: SUBSCRIPTION_AUTH_SOURCE, useExisting: AuthService },
  provideSubscriptionBanner(environment.apiBaseUrl),
]
```

در قالب AppShell: `<jip-subscription-banner></jip-subscription-banner>`

در کلاینت API اپ، هنگام دریافت پاسخ 403 با کد `SUBSCRIPTION_INACTIVE`، متد
`SubscriptionInactiveStore.notifyInactive()` فراخوانی شود تا بنر به حالت «تمدید» برود.
