/**
 * Authorization — پیاده‌سازی Kysely روی جداول sensitive_approvals و role_permissions.
 *
 * هر دو جدول RLS سازمانی دارند؛ همهٔ دسترسی‌ها از طریق withEffectiveTenant با
 * سازمان همان سند انجام می‌شود. شناسهٔ بازیگران متن آزاد است (migration 040).
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { ApprovalStatus, SensitiveApproval } from '../domain/approval.js';
import type { AuthorizationPermission, AuthorizationRole } from '../domain/permissions.js';
import type { RolePermissionEffect, RolePermissionOverride } from '../domain/role-permissions.js';
import type { ApprovalRepository } from '../application/ports.js';
import type { RolePermissionRepository } from '../application/role-permissions.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;
const str = (v: unknown): string => String(v);
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const date = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)));
const optDate = (v: unknown): Date | null =>
  v === null || v === undefined ? null : v instanceof Date ? v : new Date(String(v));

function toApproval(r: Row): SensitiveApproval {
  const payload = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
  return {
    id: str(r.id),
    organizationId: str(r.organization_id),
    action: str(r.action),
    payload: (payload ?? {}) as Record<string, unknown>,
    requestedBy: str(r.requested_by),
    requestedAt: date(r.requested_at),
    expiresAt: date(r.expires_at),
    status: str(r.status) as ApprovalStatus,
    decidedBy: optStr(r.decided_by),
    decidedAt: optDate(r.decided_at),
    reason: optStr(r.reason),
  };
}

function approvalValues(a: SensitiveApproval): Record<string, unknown> {
  return {
    id: a.id,
    organization_id: a.organizationId,
    action: a.action,
    payload: JSON.stringify(a.payload),
    requested_by: a.requestedBy,
    requested_at: a.requestedAt,
    expires_at: a.expiresAt,
    status: a.status,
    decided_by: a.decidedBy,
    decided_at: a.decidedAt,
    reason: a.reason,
  };
}

export class KyselyApprovalRepository implements ApprovalRepository {
  constructor(private readonly d: Db) {}

  async create(approval: SensitiveApproval): Promise<SensitiveApproval> {
    await withEffectiveTenant(this.d, approval.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('sensitive_approvals')
        .values(approvalValues(approval) as never).execute();
    });
    return approval;
  }

  async findById(organizationId: string, id: string): Promise<SensitiveApproval | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('sensitive_approvals').selectAll()
        .where('id', '=', id).where('organization_id', '=', organizationId).executeTakeFirst());
    return row === undefined ? null : toApproval(row as Row);
  }

  async listByOrg(organizationId: string): Promise<SensitiveApproval[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('sensitive_approvals').selectAll()
        .where('organization_id', '=', organizationId)
        .orderBy('requested_at', 'desc').execute());
    return rows.map((r) => toApproval(r as Row));
  }

  async update(approval: SensitiveApproval): Promise<SensitiveApproval> {
    await withEffectiveTenant(this.d, approval.organizationId, async (trx) => {
      const { id: _id, organization_id: _org, requested_by: _by, requested_at: _at, ...rest } =
        approvalValues(approval);
      await (trx as unknown as Db).updateTable('sensitive_approvals').set(rest as never)
        .where('id', '=', approval.id).where('organization_id', '=', approval.organizationId).execute();
    });
    return approval;
  }
}

function toOverride(r: Row): RolePermissionOverride {
  return {
    id: str(r.id),
    organizationId: str(r.organization_id),
    roleCode: str(r.role_code) as AuthorizationRole,
    permissionCode: str(r.permission_code) as AuthorizationPermission,
    resourceScope: str(r.resource_scope),
    effect: str(r.effect) as RolePermissionEffect,
    seedVersion: Number(r.seed_version),
    updatedBy: optStr(r.updated_by),
    updatedAt: date(r.updated_at),
  };
}

export class KyselyRolePermissionRepository implements RolePermissionRepository {
  constructor(private readonly d: Db) {}

  async upsert(override: RolePermissionOverride): Promise<RolePermissionOverride> {
    await withEffectiveTenant(this.d, override.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('role_permissions').values({
        id: override.id,
        organization_id: override.organizationId,
        role_code: override.roleCode,
        permission_code: override.permissionCode,
        resource_scope: override.resourceScope,
        effect: override.effect,
        seed_version: override.seedVersion,
        updated_by: override.updatedBy,
        updated_at: override.updatedAt,
      } as never).onConflict((oc) => oc.columns(['organization_id', 'role_code', 'permission_code']).doUpdateSet({
        resource_scope: override.resourceScope,
        effect: override.effect,
        seed_version: override.seedVersion,
        updated_by: override.updatedBy,
        updated_at: override.updatedAt,
      } as never)).execute();
    });
    return override;
  }

  async listByOrganization(organizationId: string): Promise<RolePermissionOverride[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('role_permissions').selectAll()
        .where('organization_id', '=', organizationId).orderBy('role_code', 'asc').execute());
    return rows.map((r) => toOverride(r as Row));
  }
}
