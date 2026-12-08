/** Reporting in-memory repos (tenant-scoped). */
import type { ExportJob, Projection } from '../domain/report.js';
import type { ExportJobRepository, ProjectionRepository } from '../application/ports.js';

export class InMemoryExportJobRepository implements ExportJobRepository {
  private readonly items = new Map<string, ExportJob>();
  async create(job: ExportJob): Promise<ExportJob> { this.items.set(job.id, job); return job; }
  async findById(org: string, id: string): Promise<ExportJob | null> {
    const f = this.items.get(id);
    return f !== undefined && f.organizationId === org ? f : null;
  }
  async findByIdempotencyKey(org: string, key: string): Promise<ExportJob | null> {
    for (const f of this.items.values()) {
      if (f.organizationId === org && f.idempotencyKey === key) return f;
    }
    return null;
  }
  async list(org: string): Promise<ExportJob[]> {
    return [...this.items.values()].filter((f) => f.organizationId === org);
  }
}

export class InMemoryProjectionRepository implements ProjectionRepository {
  private readonly items = new Map<string, Projection[]>();
  async record(p: Projection): Promise<Projection> {
    const key = p.organizationId + '|' + p.code;
    const arr = this.items.get(key) ?? [];
    arr.push(p);
    this.items.set(key, arr);
    return p;
  }
  async latest(org: string, code: string): Promise<Projection | null> {
    const arr = this.items.get(org + '|' + code) ?? [];
    return arr.length === 0 ? null : arr[arr.length - 1];
  }
  async listCodes(org: string): Promise<string[]> {
    const codes = new Set<string>();
    for (const arr of this.items.values()) {
      for (const p of arr) {
        if (p.organizationId === org) codes.add(p.code);
      }
    }
    return [...codes];
  }
}
