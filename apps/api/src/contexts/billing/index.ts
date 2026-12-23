/**
 * Billing context — public API (barrel).
 *
 * سایر contextها فقط می‌توانند از این فایل import کنند، نه از
 * billing/domain، billing/application، billing/infrastructure یا billing/presentation.
 */

export const BILLING_CONTEXT = 'billing';

export type {
  Plan,
} from './domain/plan.js';
export type {
  Subscription,
  SubscriptionStatus,
  SubscriptionEvent,
} from './domain/subscription.js';
export type {
  Invoice,
  InvoiceStatus,
} from './domain/invoice.js';
export type {
  Payment,
  PaymentStatus,
} from './domain/payment.js';
export type {
  PlanRepository,
  SubscriptionRepository,
  InvoiceRepository,
  PaymentRepository,
  Clock,
  IdGenerator,
  PaymentGateway,
} from './application/ports.js';
export {
  createPlanUseCase,
  getPlan,
  listPlans,
  createSubscriptionUseCase,
  getSubscriptionByOrganization,
  handleSubscriptionEvent,
  cancelSubscription,
  reactivateSubscription,
  renewSubscription,
  issueInvoiceUseCase,
  initiatePaymentUseCase,
  handlePaymentCallbackUseCase,
  voidInvoiceUseCase,
  listInvoices,
  getInvoice,
} from './application/index.js';
export {
  registerBillingRoutes,
} from './presentation/billing.routes.js';

export {
  FeatureNotEntitledError,
  LimitExceededError,
  SubscriptionInactiveError,
} from './domain/errors.js';
export {
  hasFeature,
  getLimit,
  assertFeature,
  assertWithinLimit,
} from './domain/entitlement.js';
export {
  enforceFeature,
  enforceLimit,
} from './application/entitlement-enforcement.js';
export type { EntitlementEnforcementDeps } from './application/entitlement-enforcement.js';
export {
  evaluateDueSubscriptions,
  evaluateSubscriptionById,
  evaluateSubscriptionForOrganization,
} from './application/evaluate-subscriptions.js';
export type {
  EvaluateSubscriptionsDeps,
  EvaluateSubscriptionsInput,
  EvaluateSubscriptionsOutput,
} from './application/evaluate-subscriptions.js';
export { DEFAULT_GRACE_DAYS, hasPaidAccess, evaluateLifecycle } from './domain/lifecycle.js';
export type { LifecyclePolicy, LifecycleEvaluation } from './domain/lifecycle.js';
