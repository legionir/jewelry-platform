/** Platform-admin ports. */
import type { AdminAuditEntry } from '../domain/admin-audit.js';
import type { ProviderKind, ProviderRecord } from '../domain/provider.js';
import type { SupportTicket } from '../domain/support.js';
import type { TenantRecord, TenantStatus } from '../domain/tenant.js';

export interface IdGenerator { generate(): string; }
export interface Clock { now(): Date; }
export const systemClock: Clock = { now: () => new Date() };
export const uuidGenerator: IdGenerator = { generate: () => crypto.randomUUID() };

export interface TenantRepository {
  upsert(record: TenantRecord): Promise<TenantRecord>;
  findById(organizationId: string): Promise<TenantRecord | null>;
  list(status?: TenantStatus): Promise<TenantRecord[]>;
}

export interface SupportRepository {
  create(ticket: SupportTicket): Promise<SupportTicket>;
  findById(id: string): Promise<SupportTicket | null>;
  listByOrg(organizationId: string): Promise<SupportTicket[]>;
  update(ticket: SupportTicket): Promise<SupportTicket>;
}

export interface ProviderRepository {
  get(kind: ProviderKind): Promise<ProviderRecord | null>;
  set(record: ProviderRecord): Promise<ProviderRecord>;
  list(): Promise<ProviderRecord[]>;
}

export interface AdminAuditRepository {
  append(entry: AdminAuditEntry): Promise<AdminAuditEntry>;
  list(input?: { actorOrg?: string | undefined; action?: string | undefined; limit?: number | undefined }): Promise<AdminAuditEntry[]>;
}

/** دسترسی حداقلی به outbox برای replay (در routes/index روی repo واقعی بسته می‌شود). */
export interface OutboxAccess {
  findById(id: string): Promise<{ id: string; status: string; attempts: number } | null>;
  requeue(id: string, now: Date): Promise<{ id: string; status: string; attempts: number }>;
}

/** probe خودکار یک provider (فقط tax/rate وصل می‌شود). */
export type ProviderProbe = () => Promise<{ ok: boolean; latencyMs: number; message: string }>;
