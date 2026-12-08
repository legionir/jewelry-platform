/**
 * Pricing context — پیاده‌سازی in-memory مشاهدات نرخ.
 */

import type { RateObservation } from '../domain/rate-observation.js';
import type { RateObservationRepository } from '../application/observations.js';

/** مخزن in-memory مشاهدات نرخ. */
export class InMemoryRateObservationRepository implements RateObservationRepository {
  private readonly store = new Map<string, RateObservation>();

  async create(observation: RateObservation): Promise<RateObservation> {
    this.store.set(observation.id, observation);
    return observation;
  }

  async findById(id: string): Promise<RateObservation | null> {
    return this.store.get(id) ?? null;
  }

  async listValidAt(organizationId: string | null, metalCode: string, at: Date): Promise<RateObservation[]> {
    return [...this.store.values()].filter(
      (o) =>
        o.organizationId === organizationId &&
        o.metalCode === metalCode &&
        o.status === 'approved' &&
        o.validFrom <= at &&
        (o.validUntil === null || at <= o.validUntil),
    );
  }

  async update(observation: RateObservation): Promise<RateObservation> {
    this.store.set(observation.id, observation);
    return observation;
  }
}
