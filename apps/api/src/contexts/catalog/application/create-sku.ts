/**
 * Catalog context — use case «ایجاد واحد فروش (SKU)».
 *
 * جریان: بررسی وجود طرح والد، بررسی یکتایی skuCode در سازمان، سپس ساخت SKU.
 */

import { createSku } from '../domain/sku.js';
import { DesignNotFoundError, DuplicateSkuCodeError } from '../domain/errors.js';
import type { Clock, DesignRepository, IdGenerator, SkuRepository } from './ports.js';

/** وابستگی‌های use case ایجاد SKU. */
export interface CreateSkuDeps {
  skuRepository: SkuRepository;
  designRepository: DesignRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreateSkuInput {
  organizationId: string;
  designId: string;
  skuCode: string;
  barcode?: string | null;
  description?: string;
}

/** خروجی use case. */
export interface CreateSkuOutput {
  id: string;
  organizationId: string;
  designId: string;
  skuCode: string;
  barcode: string | null;
  description: string;
  isActive: boolean;
  createdAt: Date;
}

/** اجرای use case ایجاد SKU. */
export async function createSkuUseCase(
  deps: CreateSkuDeps,
  input: CreateSkuInput,
): Promise<CreateSkuOutput> {
  const design = await deps.designRepository.findById(input.organizationId, input.designId);
  if (design === null) {
    throw new DesignNotFoundError(input.designId);
  }

  const skuCode = input.skuCode.trim();
  const existing = await deps.skuRepository.findBySkuCode(input.organizationId, skuCode);
  if (existing !== null) {
    throw new DuplicateSkuCodeError(skuCode);
  }

  const sku = createSku({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    designId: input.designId,
    skuCode,
    ...(input.barcode !== undefined ? { barcode: input.barcode } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    createdAt: deps.clock.now(),
  });
  const saved = await deps.skuRepository.create(sku);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    designId: saved.designId,
    skuCode: saved.skuCode,
    barcode: saved.barcode,
    description: saved.description,
    isActive: saved.isActive,
    createdAt: saved.createdAt,
  };
}
