/** Financial Accounting context — repository in-memory تسویه‌نامه‌ها. */

import type { Settlement } from '../domain/settlement.js';
import type { SettlementRepository } from '../application/settlement-ports.js';

/** نگه‌داری تسویه‌نامه‌ها در حافظه (حالت بدون DB). */
export class InMemorySettlementRepository implements SettlementRepository {
  private readonly items = new Map<string, Settlement>();

  async create(settlement: Settlement): Promise<Settlement> {
    this.items.set(settlement.id, settlement);
    return settlement;
  }

  async listByOrganization(organizationId: string): Promise<Settlement[]> {
    return [...this.items.values()].filter((item) => item.organizationId === organizationId);
  }

  async findById(organizationId: string, id: string): Promise<Settlement | null> {
    const item = this.items.get(id);
    return item !== undefined && item.organizationId === organizationId ? item : null;
  }
}
