/**
 * Catalog context — use caseهای شناسه انطباق محصول.
 */

import {
  rejectComplianceData,
  upsertComplianceData,
  verifyComplianceData,
  type ProductComplianceData,
} from '../domain/product-compliance.js';
import { SkuNotFoundError } from '../domain/errors.js';
import type { SkuRepository } from './ports.js';

/** پورت ذخیره شناسه‌های انطباق. */
export interface ComplianceDataRepository {
  upsert(record: ProductComplianceData): Promise<ProductComplianceData>;
  findBySku(organizationId: string, skuId: string): Promise<ProductComplianceData | null>;
  update(record: ProductComplianceData): Promise<ProductComplianceData>;
}

/** وابستگی‌های مشترک. */
export interface ComplianceDeps {
  complianceRepository: ComplianceDataRepository;
  skuRepository: SkuRepository;
  idGenerator: { generate(): string };
}

async function requireSku(deps: ComplianceDeps, organizationId: string, skuId: string): Promise<void> {
  const sku = await deps.skuRepository.findById(organizationId, skuId);
  if (sku === null) throw new SkuNotFoundError(skuId);
}

/** ثبت/به‌روزرسانی شناسه انطباق SKU. */
export async function upsertComplianceDataUseCase(
  deps: ComplianceDeps,
  input: {
    organizationId: string;
    skuId: string;
    manufacturerCode: string;
    standardMark?: string | null | undefined;
    assayReference?: string | null | undefined;
    certificateDocumentId?: string | null | undefined;
  },
): Promise<ProductComplianceData> {
  await requireSku(deps, input.organizationId, input.skuId);
  const existing = await deps.complianceRepository.findBySku(input.organizationId, input.skuId);
  const record = upsertComplianceData({
    id: existing?.id ?? deps.idGenerator.generate(),
    organizationId: input.organizationId,
    skuId: input.skuId,
    manufacturerCode: input.manufacturerCode,
    standardMark: input.standardMark,
    assayReference: input.assayReference,
    certificateDocumentId: input.certificateDocumentId,
  });
  if (existing === null) return deps.complianceRepository.upsert(record);
  return deps.complianceRepository.update({ ...record, verifiedSource: existing.verifiedSource, verifiedAt: existing.verifiedAt, status: existing.status });
}

/** تأیید رسمی رکورد انطباق. */
export async function verifyComplianceDataUseCase(
  deps: ComplianceDeps,
  input: { organizationId: string; skuId: string; verifiedSource: string },
): Promise<ProductComplianceData> {
  const existing = await deps.complianceRepository.findBySku(input.organizationId, input.skuId);
  if (existing === null) throw new SkuNotFoundError(input.skuId);
  return deps.complianceRepository.update(verifyComplianceData(existing, { verifiedSource: input.verifiedSource }));
}

/** رد رکورد انطباق. */
export async function rejectComplianceDataUseCase(
  deps: ComplianceDeps,
  input: { organizationId: string; skuId: string },
): Promise<ProductComplianceData> {
  const existing = await deps.complianceRepository.findBySku(input.organizationId, input.skuId);
  if (existing === null) throw new SkuNotFoundError(input.skuId);
  return deps.complianceRepository.update(rejectComplianceData(existing));
}

/** خوانش شناسه انطباق SKU. */
export async function getComplianceDataUseCase(
  deps: ComplianceDeps,
  input: { organizationId: string; skuId: string },
): Promise<ProductComplianceData | null> {
  await requireSku(deps, input.organizationId, input.skuId);
  return deps.complianceRepository.findBySku(input.organizationId, input.skuId);
}
