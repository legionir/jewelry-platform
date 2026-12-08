/**
 * Network context — پیاده‌سازی in-memory ارجاع‌های تجاری.
 */

import {
  isTradeReferenceVisibleTo,
  type TradeReference,
} from '../domain/trade-reference.js';
import type { TradeReferenceRepository } from '../application/trade-references.js';

/** مخزن in-memory ارجاع‌های تجاری. */
export class InMemoryTradeReferenceRepository implements TradeReferenceRepository {
  private readonly store = new Map<string, TradeReference>();

  async create(reference: TradeReference): Promise<TradeReference> {
    this.store.set(reference.id, reference);
    return reference;
  }

  async findById(id: string): Promise<TradeReference | null> {
    return this.store.get(id) ?? null;
  }

  async listForOrganization(organizationId: string): Promise<TradeReference[]> {
    return [...this.store.values()].filter((r) => isTradeReferenceVisibleTo(r, organizationId));
  }

  async update(reference: TradeReference): Promise<TradeReference> {
    this.store.set(reference.id, reference);
    return reference;
  }
}
