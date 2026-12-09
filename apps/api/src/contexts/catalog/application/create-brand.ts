/**
 * Catalog context — use case «ایجاد برند».
 */

import { createBrand } from '../domain/brand.js';
import type { BrandRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case ایجاد برند. */
export interface CreateBrandDeps {
  brandRepository: BrandRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreateBrandInput {
  organizationId: string;
  code: string;
  name: string;
  description?: string;
}

/** خروجی use case. */
export interface CreateBrandOutput {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  createdAt: Date;
}

/** اجرای use case ایجاد برند. */
export async function createBrandUseCase(
  deps: CreateBrandDeps,
  input: CreateBrandInput,
): Promise<CreateBrandOutput> {
  const brand = createBrand({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    name: input.name,
    ...(input.description !== undefined ? { description: input.description } : {}),
    createdAt: deps.clock.now(),
  });
  const saved = await deps.brandRepository.create(brand);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    code: saved.code,
    name: saved.name,
    description: saved.description,
    isActive: saved.isActive,
    createdAt: saved.createdAt,
  };
}
