/**
 * Catalog context — use case «ایجاد خانواده محصول».
 */

import { createFamily } from '../domain/family.js';
import type { Clock, FamilyRepository, IdGenerator } from './ports.js';

/** وابستگی‌های use case ایجاد خانواده. */
export interface CreateFamilyDeps {
  familyRepository: FamilyRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreateFamilyInput {
  organizationId: string;
  code: string;
  name: string;
  description?: string;
}

/** خروجی use case. */
export interface CreateFamilyOutput {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  createdAt: Date;
}

/** اجرای use case ایجاد خانواده محصول. */
export async function createFamilyUseCase(
  deps: CreateFamilyDeps,
  input: CreateFamilyInput,
): Promise<CreateFamilyOutput> {
  const family = createFamily({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    name: input.name,
    ...(input.description !== undefined ? { description: input.description } : {}),
    createdAt: deps.clock.now(),
  });
  const saved = await deps.familyRepository.create(family);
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
