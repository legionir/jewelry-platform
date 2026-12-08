/** Authorization infrastructure - in-memory approval repository. */
import type { SensitiveApproval } from '../domain/approval.js';
import type { ApprovalRepository } from '../application/ports.js';

export class InMemoryApprovalRepository implements ApprovalRepository {
  private readonly store = new Map<string, SensitiveApproval>();

  private key(organizationId: string, id: string): string {
    return organizationId + ':' + id;
  }

  async create(approval: SensitiveApproval): Promise<SensitiveApproval> {
    this.store.set(this.key(approval.organizationId, approval.id), approval);
    return approval;
  }

  async findById(organizationId: string, id: string): Promise<SensitiveApproval | null> {
    const found = this.store.get(this.key(organizationId, id));
    if (found === undefined) {
      return null;
    }
    return found;
  }

  async listByOrg(organizationId: string): Promise<SensitiveApproval[]> {
    const items: SensitiveApproval[] = [];
    for (const approval of this.store.values()) {
      if (approval.organizationId === organizationId) {
        items.push(approval);
      }
    }
    items.sort(function (a, b) {
      return b.requestedAt.getTime() - a.requestedAt.getTime();
    });
    return items;
  }

  async update(approval: SensitiveApproval): Promise<SensitiveApproval> {
    this.store.set(this.key(approval.organizationId, approval.id), approval);
    return approval;
  }
}
