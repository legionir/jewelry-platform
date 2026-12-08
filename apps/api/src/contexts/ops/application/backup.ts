/**
 * Ops context — use caseهای snapshot/restore.
 *
 * snapshot از مجموعه منابع (SnapshotSource) ساخته می‌شود؛ restore همه‌یا-هیچ
 * است: اگر هر منبعی خطا بدهد، هیچ منبعی بازگردانده نمی‌شود.
 */

import { createSnapshot, type Snapshot } from '../domain/backup.js';
import { RestoreFailedError, SnapshotNotFoundError } from '../domain/errors.js';
import type { SnapshotRepository, SnapshotSource, Clock, IdGenerator } from './ports.js';

/** وابستگی‌های use case پشتیبان. */
export interface BackupDeps {
  readonly snapshotRepository: SnapshotRepository;
  readonly sources: readonly SnapshotSource[];
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

/** ورودی ساخت snapshot. */
export interface CreateSnapshotInput {
  readonly organizationId: string | null;
  readonly description: string;
}

/** گرفتن snapshot از همه منابع. */
export async function createSnapshotUseCase(
  deps: BackupDeps,
  input: CreateSnapshotInput,
): Promise<{ snapshot: Snapshot }> {
  const data: Record<string, unknown> = {};
  for (const source of deps.sources) {
    data[source.name] = source.serialize();
  }
  const snapshot = createSnapshot({
    id: deps.idGenerator.generate(),
    organizationId: input.organizationId,
    description: input.description,
    data,
    now: deps.clock.now(),
  });
  await deps.snapshotRepository.create(snapshot);
  return { snapshot };
}

/** فهرست snapshotهای موجود. */
export async function listSnapshotsUseCase(
  deps: BackupDeps,
  limit: number,
): Promise<{ items: readonly Snapshot[] }> {
  const items = await deps.snapshotRepository.list(limit);
  return { items };
}

/** خواندن یک snapshot (خطای دامنه‌ای در صورت نبود). */
export async function getSnapshotUseCase(
  deps: BackupDeps,
  id: string,
): Promise<Snapshot> {
  const snapshot = await deps.snapshotRepository.findById(id);
  if (snapshot === null) {
    throw new SnapshotNotFoundError(id);
  }
  return snapshot;
}

/** بازیابی همه منابع از snapshot (همه‌یا-هیچ). */
export async function restoreSnapshotUseCase(
  deps: BackupDeps,
  id: string,
): Promise<{ restored: readonly string[]; entityCount: number; snapshot: Snapshot }> {
  const snapshot = await deps.snapshotRepository.findById(id);
  if (snapshot === null) {
    throw new SnapshotNotFoundError(id);
  }

  // فاز ۱: اعتبارسنجی همه منابع قبل از هر تغییری (همه‌یا-هیچ).
  const restorePlan: { source: SnapshotSource; data: unknown }[] = [];
  for (const source of deps.sources) {
    if (!(source.name in snapshot.data)) {
      throw new RestoreFailedError(`منبع ${source.name} در snapshot نیست.`);
    }
    restorePlan.push({ source, data: snapshot.data[source.name] });
  }

  // فاز ۲: اجرای restore.
  const restored: string[] = [];
  try {
    for (const step of restorePlan) {
      step.source.restore(step.data);
      restored.push(step.source.name);
    }
  } catch (error) {
    throw new RestoreFailedError(error instanceof Error ? error.message : 'خطای ناشناخته');
  }

  const snapshotId = snapshot.id;
  return {
    restored,
    entityCount: countEntities(snapshot),
    snapshot: { ...snapshot, id: snapshotId },
  };
}

/** شمارش entityهای snapshot. */
function countEntities(snapshot: Snapshot): number {
  let count = 0;
  for (const value of Object.values(snapshot.data)) {
    if (Array.isArray(value)) count += value.length;
  }
  return count;
}
