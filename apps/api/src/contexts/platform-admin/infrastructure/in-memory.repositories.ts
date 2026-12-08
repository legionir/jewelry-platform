/** Platform-admin in-memory repos. */
import type { AdminAuditEntry } from '../domain/admin-audit.js';
import type { ProviderKind, ProviderRecord } from '../domain/provider.js';
import type { SupportTicket } from '../domain/support.js';
import type { TenantRecord, TenantStatus } from '../domain/tenant.js';
import type { AdminAuditRepository, ProviderRepository, SupportRepository, TenantRepository } from '../application/ports.js';

export class InMemoryTenantRepository implements TenantRepository {
  private readonly items = new Map<string, TenantRecord>();
  async upsert(record: TenantRecord): Promise<TenantRecord> {
    const existing = this.items.get(record.organizationId);
    if (existing !== undefined) {
      existing.name = record.name;
      existing.planCode = record.planCode;
      existing.updatedAt = record.updatedAt;
      return existing;
    }
    this.items.set(record.organizationId, record);
    return record;
  }
  async findById(organizationId: string): Promise<TenantRecord | null> {
    return this.items.get(organizationId) ?? null;
  }
  async list(status?: TenantStatus): Promise<TenantRecord[]> {
    const all = [...this.items.values()];
    if (status === undefined) return all;
    return all.filter((t) => t.status === status);
  }
}

export class InMemorySupportRepository implements SupportRepository {
  private readonly items = new Map<string, SupportTicket>();
  async create(ticket: SupportTicket): Promise<SupportTicket> { this.items.set(ticket.id, ticket); return ticket; }
  async findById(id: string): Promise<SupportTicket | null> { return this.items.get(id) ?? null; }
  async listByOrg(organizationId: string): Promise<SupportTicket[]> {
    return [...this.items.values()].filter((t) => t.organizationId === organizationId);
  }
  async update(ticket: SupportTicket): Promise<SupportTicket> { this.items.set(ticket.id, ticket); return ticket; }
}

export class InMemoryProviderRepository implements ProviderRepository {
  private readonly items = new Map<ProviderKind, ProviderRecord>();
  async get(kind: ProviderKind): Promise<ProviderRecord | null> { return this.items.get(kind) ?? null; }
  async set(record: ProviderRecord): Promise<ProviderRecord> { this.items.set(record.kind, record); return record; }
  async list(): Promise<ProviderRecord[]> { return [...this.items.values()]; }
}

export class InMemoryAdminAuditRepository implements AdminAuditRepository {
  private readonly items: AdminAuditEntry[] = [];
  async append(entry: AdminAuditEntry): Promise<AdminAuditEntry> { this.items.push(entry); return entry; }
  async list(input?: { actorOrg?: string; action?: string; limit?: number }): Promise<AdminAuditEntry[]> {
    const limit = input !== undefined && input.limit !== undefined ? input.limit : 100;
    const filtered = this.items.filter((e) => {
      if (input !== undefined && input.actorOrg !== undefined && e.actorOrg !== input.actorOrg) return false;
      if (input !== undefined && input.action !== undefined && e.action !== input.action) return false;
      return true;
    });
    return filtered.slice(-limit).reverse();
  }
}
