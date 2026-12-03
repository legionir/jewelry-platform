/**
 * Catalog context — use case «ایجاد طرح».
 *
 * جریان: بررسی وجود خانواده والد، سپس ساخت طرح با اعتبارسنجی دامنه.
 */

import { createDesign } from '../domain/design.js';
import { FamilyNotFoundError } from '../domain/errors.js';
import type { Clock, DesignRepository, FamilyRepository, IdGenerator } from './ports.js';

/** وابستگی‌های use case ایجاد طرح. */
export interface CreateDesignDeps {
  designRepository: DesignRepository;
  familyRepository: FamilyRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreateDesignInput {
  organizationId: string;
  familyId: string;
  code: string;
  name: string;
  description?: string;
  /** عیار پیش‌فرض بر مبنای 1000؛ پیش‌فرض 750. */
  defaultFineness?: number;
  /** وزن پیش‌فرض به گرم؛ NUMERIC(20,6) به‌صورت string. */
  defaultWeightG?: string;
}

/** خروجی use case. */
export interface CreateDesignOutput {
  id: string;
  organizationId: string;
  familyId: string;
  code: string;
  name: string;
  description: string;
  defaultFineness: number;
  defaultWeightG: string;
  isActive: boolean;
  createdAt: Date;
}

/** اجرای use case ایجاد طرح. */
export async function createDesignUseCase(
  deps: CreateDesignDeps,
  input: CreateDesignInput,
): Promise<CreateDesignOutput> {
  const family = await deps.familyRepository.findById(input.organizationId, input.familyId);
  if (family === null) {
    throw new FamilyNotFoundError(input.familyId);
  }

  const design = createDesign({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    familyId: input.familyId,
    code: input.code,
    name: input.name,
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.defaultFineness !== undefined ? { defaultFineness: input.defaultFineness } : {}),
    ...(input.defaultWeightG !== undefined ? { defaultWeightG: input.defaultWeightG } : {}),
    createdAt: deps.clock.now(),
  });
  const saved = await deps.designRepository.create(design);
  return {
    id: saved.id,
    organizationId: saved.organizationId,
    familyId: saved.familyId,
    code: saved.code,
    name: saved.name,
    description: saved.description,
    defaultFineness: saved.defaultFineness,
    defaultWeightG: saved.defaultWeightG,
    isActive: saved.isActive,
    createdAt: saved.createdAt,
  };
}
