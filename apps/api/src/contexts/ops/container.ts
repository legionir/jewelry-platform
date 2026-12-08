/**
 * Ops context — سازنده وابستگی‌ها (تزریق وابستگی).
 */

import { InMemoryMetricsRegistry } from './domain/metrics.js';
import {
  InMemoryLogRepository,
  InMemorySnapshotRepository,
  SystemClock,
  SequentialIdGenerator,
} from './infrastructure/in-memory.repositories.js';
import type { SnapshotSource } from './application/ports.js';
import type { OpsRoutesDeps } from './presentation/ops.routes.js';

/** ساخت وابستگی‌های پیش‌فرض routeهای ops (in-memory). */
export function createOpsDeps(
  sources: readonly SnapshotSource[] = [],
  options: {
    readonly startedAt?: Date;
    readonly idGenerator?: () => string;
    readonly clock?: () => Date;
  } = {},
): OpsRoutesDeps {
  const clock = new SystemClock();
  const idGenerator = new SequentialIdGenerator('snap');
  const metrics = new InMemoryMetricsRegistry(options.startedAt ?? clock.now());
  return {
    metricsRegistry: metrics,
    logRepository: new InMemoryLogRepository(1000),
    snapshotRepository: new InMemorySnapshotRepository(),
    sources,
    startedAt: options.startedAt ?? clock.now(),
    idGenerator: options.idGenerator ?? (() => idGenerator.generate()),
    clock: options.clock ?? (() => clock.now()),
  };
}
