/**
 * Compliance context — use caseهای rulebook نسخه‌دار.
 *
 * ایجاد نسخه جدید (immutable)، فعال‌سازی نسخه با تاریخ اثر، و تعیین نسخه فعال
 * در لحظهٔ مشخص. نسخه‌ها هرگز بازنویسی نمی‌شوند؛ «نسخه فعال در لحظهٔ t»
 * جدیدترین نسخهٔ فعال‌شده‌ای است که effectiveFrom آن <= t باشد.
 */

import {
  createRulebookVersion,
  activateRulebookVersion,
  resolveActiveVersionAt,
  RulebookVersionStatus,
  type RulebookVersion,
} from '../domain/rulebook.js';
import {
  RulebookVersionNotFoundError,
  RulebookVersionImmutableError,
  InvalidEffectiveDateError,
} from '../domain/errors.js';
import type { RulebookRepository, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use caseهای rulebook. */
export interface RulebookDeps {
  rulebookRepository: RulebookRepository;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** ورودی ایجاد نسخه جدید. */
export interface CreateRulebookVersionInput {
  organizationId: string;
  code: string;
  content: string;
  createdByUserId: string;
}

/** ایجاد نسخه جدید (همیشه draft، شماره نسخه خودکار). */
export async function createRulebookVersionUseCase(
  deps: RulebookDeps,
  input: CreateRulebookVersionInput,
): Promise<{ version: RulebookVersion }> {
  const existing = await deps.rulebookRepository.listByOrganization(input.organizationId);
  const nextVersion =
    existing
      .filter((v) => v.code === input.code)
      .reduce((max, v) => Math.max(max, v.version), 0) + 1;

  const version = createRulebookVersion({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    code: input.code,
    version: nextVersion,
    content: input.content,
    createdByUserId: input.createdByUserId,
    createdAt: deps.clock.now(),
  });

  await deps.rulebookRepository.create(version);
  return { version };
}

/** ورودی فعال‌سازی نسخه. */
export interface ActivateRulebookVersionInput {
  organizationId: string;
  versionId: string;
  /** تاریخ اثر (ISO string). */
  effectiveFrom: string;
}

/** فعال‌سازی نسخه با تاریخ اثر (نسخه‌های قبلی دست‌نخورده می‌مانند). */
export async function activateRulebookVersionUseCase(
  deps: RulebookDeps,
  input: ActivateRulebookVersionInput,
): Promise<{ version: RulebookVersion }> {
  const effectiveFrom = new Date(input.effectiveFrom);
  if (Number.isNaN(effectiveFrom.getTime())) {
    throw new InvalidEffectiveDateError(input.effectiveFrom);
  }

  const version = await deps.rulebookRepository.findById(input.versionId, input.organizationId);
  if (!version || version.organizationId !== input.organizationId) {
    throw new RulebookVersionNotFoundError(input.versionId);
  }
  if (version.status !== RulebookVersionStatus.Draft) {
    throw new RulebookVersionImmutableError(version.id);
  }

  // نسخه‌های قبلی بازنویسی نمی‌شوند (immutable)؛ «نسخه فعال در لحظهٔ t»
  // با resolveActiveVersionAt و بر اساس effectiveFrom تعیین می‌شود.
  const activated = activateRulebookVersion(version, effectiveFrom);
  await deps.rulebookRepository.update(activated);
  return { version: activated };
}

/** نسخه فعال rulebook در لحظهٔ مشخص (پیش‌فرض: اکنون). */
export async function getActiveRulebookVersionUseCase(
  deps: RulebookDeps,
  input: { organizationId: string; code: string; at?: string },
): Promise<{ version: RulebookVersion | null }> {
  const at = input.at ? new Date(input.at) : deps.clock.now();
  if (input.at && Number.isNaN(at.getTime())) {
    throw new InvalidEffectiveDateError(input.at);
  }
  const all = await deps.rulebookRepository.listByOrganization(input.organizationId);
  const candidates = all.filter((v) => v.code === input.code);
  return { version: resolveActiveVersionAt(candidates, at) };
}

/** فهرست نسخه‌های rulebook سازمان با پالایش اختیاری code/status. */
export async function listRulebookVersionsUseCase(
  deps: RulebookDeps,
  input: { organizationId: string; code?: string | undefined; status?: string | undefined },
): Promise<{ versions: RulebookVersion[] }> {
  const all = await deps.rulebookRepository.listByOrganization(input.organizationId);
  const versions = all.filter((v) => {
    if (input.code !== undefined && v.code !== input.code) {
      return false;
    }
    if (input.status !== undefined && v.status !== input.status) {
      return false;
    }
    return true;
  });
  return { versions };
}

/** خواندن یک نسخه مشخص (نسخه‌های قدیمی همیشه بدون تغییر خوانده می‌شوند). */
export async function getRulebookVersionUseCase(
  deps: RulebookDeps,
  input: { organizationId: string; versionId: string },
): Promise<{ version: RulebookVersion }> {
  const version = await deps.rulebookRepository.findById(input.versionId, input.organizationId);
  if (!version || version.organizationId !== input.organizationId) {
    throw new RulebookVersionNotFoundError(input.versionId);
  }
  return { version };
}
