/**
 * Billing context — domain barrel.
 */

export type {
  Invoice,
  InvoiceStatus,
  CreateInvoiceInput,
  IssueInvoiceInput,
  MarkPaidInput,
  VoidInvoiceInput,
  MarkOverdueInput,
  generateInvoiceNumber,
  createInvoice,
  issueInvoice,
  markPaid,
  voidInvoice,
  markOverdue,
} from './invoice.js';
export type {
  Payment,
  PaymentStatus,
  CreatePaymentInput,
  createPayment,
  markSucceeded,
  markFailed,
} from './payment.js';
export {
  BillingError,
  InvalidTransitionError,
  PlanNotFoundError,
  PlanInactiveError,
  SubscriptionNotFoundError,
  InvalidPlanConfigError,
  InvoiceNotFoundError,
  PaymentNotFoundError,
  InvoiceAlreadyPaidError,
  InvalidInvoiceAmountError,
  FeatureNotEntitledError,
  LimitExceededError,
  SubscriptionInactiveError,
} from './errors.js';

export {
  hasFeature,
  getLimit,
  assertFeature,
  assertWithinLimit,
} from './entitlement.js';

export {
  DEFAULT_GRACE_DAYS,
  hasPaidAccess,
  evaluateLifecycle,
} from './lifecycle.js';
export type { LifecyclePolicy, LifecycleEvaluation } from './lifecycle.js';
