/**
 * Catalog context — شناسه انطباق محصول (DATA_MODEL §6: catalog.product_compliance_data).
 *
 * manufacturer_code، نشان استاندارد، ارجاع عیارسنجی و سند گواهی هر SKU.
 * صرف ثبت داده به معنی تأیید رسمی/اصالت نیست؛ تأیید با verify جدا می‌شود.
 */

import { CatalogError } from './errors.js';

/** وضعیت رکورد انطباق. */
export const ComplianceStatus = {
  Draft: 'draft',
  Verified: 'verified',
  Rejected: 'rejected',
} as const;

export type ComplianceStatus = (typeof ComplianceStatus)[keyof typeof ComplianceStatus];

/** entity شناسه انطباق محصول. */
export interface ProductComplianceData {
  readonly id: string;
  readonly organizationId: string;
  readonly skuId: string;
  readonly manufacturerCode: string;
  readonly standardMark: string | null;
  readonly assayReference: string | null;
  readonly certificateDocumentId: string | null;
  readonly verifiedSource: string | null;
  readonly verifiedAt: Date | null;
  readonly status: ComplianceStatus;
}

/** خطای رکورد انطباق. */
export class ComplianceDataError extends CatalogError {
  constructor(code: string, message: string, statusCode = 400) {
    super(code, message, statusCode);
    this.name = 'ComplianceDataError';
  }
}

/** ورودی ثبت/به‌روزرسانی شناسه انطباق. */
export interface UpsertComplianceInput {
  id: string;
  organizationId: string;
  skuId: string;
  manufacturerCode: string;
  standardMark?: string | null | undefined;
  assayReference?: string | null | undefined;
  certificateDocumentId?: string | null | undefined;
}

/** ثبت یا به‌روزرسانی شناسه انطباق (وضعیت به draft برمی‌گردد). */
export function upsertComplianceData(input: UpsertComplianceInput): ProductComplianceData {
  if (input.manufacturerCode.trim().length === 0) {
    throw new ComplianceDataError('INVALID_MANUFACTURER', 'کد سازنده الزامی است.', 400);
  }
  return {
    id: input.id,
    organizationId: input.organizationId,
    skuId: input.skuId,
    manufacturerCode: input.manufacturerCode.trim(),
    standardMark: input.standardMark ?? null,
    assayReference: input.assayReference ?? null,
    certificateDocumentId: input.certificateDocumentId ?? null,
    verifiedSource: null,
    verifiedAt: null,
    status: ComplianceStatus.Draft,
  };
}

/** تأیید رسمی رکورد انطباق (منبع و زمان ثبت می‌شود). */
export function verifyComplianceData(
  record: ProductComplianceData,
  input: { verifiedSource: string; verifiedAt?: Date },
): ProductComplianceData {
  if (input.verifiedSource.trim().length === 0) {
    throw new ComplianceDataError('INVALID_SOURCE', 'منبع تأیید الزامی است.', 400);
  }
  return {
    ...record,
    verifiedSource: input.verifiedSource.trim(),
    verifiedAt: input.verifiedAt ?? new Date(),
    status: ComplianceStatus.Verified,
  };
}

/** رد رکورد انطباق. */
export function rejectComplianceData(record: ProductComplianceData): ProductComplianceData {
  if (record.status === ComplianceStatus.Verified) {
    throw new ComplianceDataError('ALREADY_VERIFIED', 'رکورد تأییدشده قابل رد نیست.', 409);
  }
  return { ...record, status: ComplianceStatus.Rejected };
}
