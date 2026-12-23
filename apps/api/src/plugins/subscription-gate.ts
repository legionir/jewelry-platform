/**
 * @jip/api — Fastify plugin: اجبار اشتراک فعال برای عملیات نوشتن سازمانی.
 *
 * مدل درآمدی پلتفرم فقط اشتراک است؛ بنابراین سازمان بدون اشتراک معتبر
 * (trial/active/grace در زمان مجاز) نباید بتواند داده تجاری جدید بنویسد.
 * خواندن و خروجی گرفتن (GET/HEAD) و مسیرهای billing (تمدید، پرداخت، لغو،
 * reactivate)، auth، admin و health همیشه باز می‌مانند تا امکان تمدید و
 * export اطلاعات حفظ شود (طبق SUBSCRIPTIONS_AND_IRAN).
 *
 * پیش‌فرض: فقط در production فعال است (env.SUBSCRIPTION_GATE در app.ts).
 */

import type { FastifyInstance } from 'fastify';
import { hasPaidAccess, SubscriptionInactiveError } from '../contexts/billing/index.js';
import type { Clock, SubscriptionRepository } from '../contexts/billing/application/ports.js';

export interface SubscriptionGateOptions {
  subscriptionRepository: SubscriptionRepository;
  clock: Clock;
  enabled: boolean;
}

/** متدهای نوشتن که نیازمند اشتراک فعال هستند. */
const WRITE_METHODS: readonly string[] = ['POST', 'PUT', 'PATCH', 'DELETE'];

/** مسیرهایی که از اجبار اشتراک مستثنا هستند (billing/auth/admin/سیستم). */
const EXEMPT_PREFIXES: readonly string[] = [
  '/auth',
  '/me',
  '/invitations',
  '/healthz',
  '/readyz',
  '/admin',
  '/billing',
  '/plans',
  '/organizations',
  '/invoices',
  '/payments',
  '/outbox',
  '/inbox',
  '/public',
  '/discovery/public',
];

function isExempt(path: string): boolean {
  return EXEMPT_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(prefix + '/'),
  );
}

function pathOf(url: string): string {
  return url.split('?')[0] ?? url;
}

/** ثبت hook سراسری دروازه اشتراک. */
export function registerSubscriptionGate(
  app: FastifyInstance,
  options: SubscriptionGateOptions,
): void {
  if (!options.enabled) return;

  app.addHook('preHandler', async (request) => {
    if (!WRITE_METHODS.includes(request.method)) return;
    const path = pathOf(request.url);
    if (isExempt(path)) return;

    const membershipOrg = request.membership?.organizationId;
    const headerOrg = request.headers['x-organization-id'];
    const organizationId =
      membershipOrg ?? (typeof headerOrg === 'string' && headerOrg !== '' ? headerOrg : null);
    if (organizationId === null || organizationId === 'platform') return;

    const subscription = await options.subscriptionRepository.findByOrganization(organizationId);
    if (subscription === null) {
      throw new SubscriptionInactiveError(organizationId, 'none');
    }
    if (!hasPaidAccess(subscription, options.clock.now())) {
      throw new SubscriptionInactiveError(organizationId, subscription.status);
    }
  });
}
