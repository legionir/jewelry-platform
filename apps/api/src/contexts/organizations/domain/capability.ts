/**
 * Organizations context — value object قابلیت (capability).
 *
 * قابلیت یک رشته از یک «مجموعه مجاز» بسته است (نه رشته آزاد) تا معنای آن در
 * سطح پلتفرم پایدار بماند. اعطا (grant) و سلب (revoke) از طریق توابع دامنه
 * اعتبارسنجی می‌شوند.
 */

import { InvalidCapabilityError } from './errors.js';

/** مجموعه مجاز قابلیت‌ها (قالب `domain.action`). */
export const CAPABILITIES = [
  'manufacturing.custom_order',
  'manufacturing.bulk_order',
  'wholesale.bulk_order',
  'retail.online_store',
  'retail.pos',
  'keifi.custom_order',
  'logistics.shipping',
  'quality.assay_certificate',
  'export.international',
  'repair.service',
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/** مجموعه برای جست‌وجوی سریع. */
export const CAPABILITY_SET: ReadonlySet<string> = new Set<string>(CAPABILITIES);

/** آیا رشته داده‌شده یک قابلیت مجاز است؟ */
export function isCapability(value: string): value is Capability {
  return CAPABILITY_SET.has(value);
}

/** اعتبارسنجی و بازگرداندن قابلیت؛ در صورت نامعتبر بودن خطا می‌دهد. */
export function assertCapability(value: string): Capability {
  if (!isCapability(value)) {
    throw new InvalidCapabilityError(value);
  }
  return value;
}

/** رکورد اعطای یک قابلیت به سازمان. */
export interface OrganizationCapability {
  readonly id: string;
  readonly organizationId: string;
  readonly capability: Capability;
  readonly grantedAt: Date;
}

/** داده لازم برای اعطای قابلیت. */
export interface GrantCapabilityInput {
  id: string;
  organizationId: string;
  capability: string;
  grantedAt?: Date;
}

/** اعطای قابلیت به سازمان (value object ساخته می‌شود). */
export function grantCapability(input: GrantCapabilityInput): OrganizationCapability {
  const capability = assertCapability(input.capability);
  return {
    id: input.id,
    organizationId: input.organizationId,
    capability,
    grantedAt: input.grantedAt ?? new Date(),
  };
}

/**
 * سلب قابلیت: اعتبارسنجی رشته و بازگرداندن مقدار نرمال‌شده برای حذف از repository.
 * حذف واقعی (idempotent) در لایه application انجام می‌شود.
 */
export function revokeCapability(organizationId: string, capability: string): Capability {
  void organizationId;
  return assertCapability(capability);
}
