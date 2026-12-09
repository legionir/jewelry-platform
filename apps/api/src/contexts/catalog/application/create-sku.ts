/**
 * Catalog context — use case «ایجاد واحد فروش (SKU)».
 *
 * جریان: بررسی وجود طرح والد، بررسی یکتایی skuCode در سازمان، سپس ساخت SKU.
 */

import { createSku } from '../domain/sku.js';
import {
  CategoryNotFoundError,
  CategoryRequiredError,
  DesignNotFoundError,
  DuplicateSkuCodeError,
} from '../domain/errors.js';
import type { CategoryRepository, Clock, DesignRepository, IdGenerator, SkuRepository } from './ports.js';

/** وابستگی‌های use case ایجاد SKU. */
export interface CreateSkuDeps {
  skuRepository: SkuRepository;
  designRepository: DesignRepository;
  categoryRepository: CategoryRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreateSkuInput {
  organizationId: string;
  designId: string;
  categoryId: string;
  skuCode: string;
  barcode?: string | null;
  description?: string;
}

/** خروجی use case. */
export interface CreateSkuOutput {
  id: string;
  organizationId: string;
  designId: string;
  categoryId: string;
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

  if (input.categoryId.trim().length === 0) {
    throw new CategoryRequiredError();
  }

  const category = await deps.categoryRepository.findById(input.organizationId, input.categoryId);
  if (category === null) {
    throw new CategoryNotFoundError(input.categoryId);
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
    categoryId: input.categoryId,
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
    categoryId: saved.categoryId,
    skuCode: saved.skuCode,
    barcode: saved.barcode,
    description: saved.description,
    isActive: saved.isActive,
    createdAt: saved.createdAt,
  };
}
