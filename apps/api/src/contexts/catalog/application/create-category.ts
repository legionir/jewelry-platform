/**
 * Catalog context — use case «ایجاد دسته‌بندی».
 *
 * جریان: بررسی وجود برند والد در سازمان، بررسی یکتایی کد در سازمان، سپس ساخت.
 */

import { createCategory } from '../domain/category.js';
import { BrandNotFoundError } from '../domain/errors.js';
import type { BrandRepository, CategoryRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case ایجاد دسته‌بندی. */
export interface CreateCategoryDeps {
  categoryRepository: CategoryRepository;
  brandRepository: BrandRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreateCategoryInput {
  organizationId: string;
  brandId: string;
  code: string;
  name: string;
  description?: string;
}

/** خروجی use case. */
export interface CreateCategoryOutput {
  id: string;
  organizationId: string;
  brandId: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  createdAt: Date;
}

/** اجرای use case ایجاد دسته‌بندی. */
export async function createCategoryUseCase(
  deps: CreateCategoryDeps,
  input: CreateCategoryInput,
): Promise<CreateCategoryOutput> {
  const brand = await deps.brandRepository.findById(input.organizationId, input.brandId);
  if (brand === null) {
    throw new BrandNotFoundError(input.brandId);
  }

  const category = createCategory({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    brandId: input.brandId,
    code: input.code,
    name: input.name,
    ...(input.description !== undefined ? { description: input.description } : {}),
    createdAt: deps.clock.now(),
  });
  const saved = await deps.categoryRepository.create(category);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    brandId: saved.brandId,
    code: saved.code,
    name: saved.name,
    description: saved.description,
    isActive: saved.isActive,
    createdAt: saved.createdAt,
  };
}
