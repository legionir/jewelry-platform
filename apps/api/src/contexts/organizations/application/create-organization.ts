/**
 * Organizations context — use case «ایجاد سازمان».
 *
 * جریان:
 * 1. اعتبارسنجی نام و نوع سازمان.
 * 2. تولید slug یکتا (از نام، با پسوند تصادفی در صورت تکرار).
 * 3. ساخت entity در دامنه و ذخیره آن.
 */

import {
  createOrganization,
  slugify,
  OrganizationType,
  ORGANIZATION_TYPES,
} from '../domain/organization.js';
import { DuplicateSlugError, InvalidOrganizationTypeError } from '../domain/errors.js';
import type { Clock, IdGenerator, OrganizationRepository } from './ports.js';

/** وابستگی‌های use case ایجاد سازمان. */
export interface CreateOrganizationDeps {
  organizationRepository: OrganizationRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

/** ورودی use case. */
export interface CreateOrganizationInput {
  name: string;
  type: string;
  /** slug دلخواه؛ اگر داده نشود از نام تولید می‌شود. */
  slug?: string;
}

/** خروجی use case. */
export interface CreateOrganizationOutput {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  status: string;
  createdAt: Date;
}

/**
 * تولید slug یکتا: ابتدا نامزد پایه، سپس در صورت تکرار پسوند تصادفی کوتاه.
 * حداکثر چند تلاش محدود تا در برابر شرایط مسابقه (race) مقاوم باشد.
 */
async function generateUniqueSlug(
  repository: OrganizationRepository,
  base: string,
  idGenerator: IdGenerator,
): Promise<string> {
  if ((await repository.findBySlug(base)) === null) {
    return base;
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = idGenerator.generate().replace(/-/g, '').slice(0, 6);
    const candidate = `${base.slice(0, 58)}-${suffix}`;
    if ((await repository.findBySlug(candidate)) === null) {
      return candidate;
    }
  }
  throw new DuplicateSlugError(base);
}

/** اجرای use case ایجاد سازمان. */
export async function createOrganizationUseCase(
  deps: CreateOrganizationDeps,
  input: CreateOrganizationInput,
): Promise<CreateOrganizationOutput> {
  if (!ORGANIZATION_TYPES.includes(input.type as OrganizationType)) {
    throw new InvalidOrganizationTypeError(input.type);
  }
  const type = input.type as OrganizationType;

  const baseSlug = input.slug !== undefined && input.slug.length > 0
    ? slugify(input.slug)
    : slugify(input.name);
  const slug = await generateUniqueSlug(deps.organizationRepository, baseSlug, deps.idGenerator);

  const organization = createOrganization({
    id: deps.idGenerator.generate(),
    name: input.name,
    slug,
    type,
    createdAt: deps.clock.now(),
  });

  const saved = await deps.organizationRepository.create(organization);
  return {
    id: saved.id,
    name: saved.name,
    slug: saved.slug,
    type: saved.type,
    status: saved.status,
    createdAt: saved.createdAt,
  };
}
