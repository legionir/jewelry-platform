/**
 * @jip/api — Fastify plugin: کنترل دسترسی مبتنی بر عضویت و نقش (RBAC).
 *
 * بعد از auth-guard اجرا می‌شود و سه چیز را تضمین می‌کند:
 * ۱) `x-organization-id` دیگر «اعتماد کورکورانه» نیست: کاربر JWT باید در آن
 *    سازمان عضویت فعال (status=active) داشته باشد؛ وگرنه 403 FORBIDDEN.
 * ۲) مجوز لازم برای متد/مسیر از جدول سیاست تعیین و با ماتریس نقش→مجوز
 *    (authorization/domain/permissions.ts) بررسی می‌شود.
 * ۳) عضویت resolve‌شده روی `request.membership` قرار می‌گیرد تا handlerها
 *    از منبع واحد استفاده کنند.
 *
 * مسیرهای بدون سازمان (auth، me، invitations/accept)، مسیرهای عمومی allowlist
 * auth-guard و مسیرهای ادمین پلتفرم (که با x-platform-key محافظت می‌شوند)
 * از این بررسی مستثنا هستند. اگر هدر سازمان نباشد، تصمیم به خود route سپرده
 * می‌شود (بخش‌های tenant-required همان‌جا 400/401 می‌دهند).
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { isPublicPath } from './auth-guard.js';
import type { MembershipRepository } from '../contexts/memberships/application/ports.js';
import {
  AUTHORIZATION_ROLES,
  AuthorizationPermission,
  hasAuthorization,
  type AuthorizationRole,
} from '../contexts/authorization/domain/permissions.js';

/** عضویت resolve‌شده‌ی کاربر برای سازمان درخواست. */
export interface RequestMembership {
  organizationId: string;
  userId: string;
  role: AuthorizationRole;
}

declare module 'fastify' {
  interface FastifyRequest {
    membership: RequestMembership | null;
  }
}

export interface AccessControlOptions {
  membershipRepository: MembershipRepository;
}

/** مسیرهایی که بررسی سازمان/نقش ندارند (خودشان هویت را مدیریت می‌کنند). */
const EXEMPT_PREFIXES: readonly string[] = ['/auth', '/me', '/invitations', '/healthz', '/readyz'];
const EXEMPT_EXACT: readonly string[] = ['/'];

function pathOf(url: string): string {
  return url.split('?')[0] ?? url;
}

function isExempt(path: string): boolean {
  if (EXEMPT_EXACT.includes(path)) {
    return true;
  }
  return EXEMPT_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + '/') || path.startsWith(prefix));
}

interface DomainPolicy {
  prefix: string;
  read: AuthorizationPermission;
  write: AuthorizationPermission;
}

const P = AuthorizationPermission;

/** جدول سیاست: پیشوند مسیر → مجوز خواندن/نوشتن. طولانی‌ترین پیشوند اول. */
const DOMAIN_POLICIES: readonly DomainPolicy[] = [
  { prefix: '/discovery/moderation', read: P.DiscoveryModerate, write: P.DiscoveryModerate },
  { prefix: '/discovery', read: P.DiscoveryRead, write: P.DiscoveryWrite },
  { prefix: '/catalog', read: P.CatalogRead, write: P.CatalogWrite },
  { prefix: '/pricing', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/parties', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/sales', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/sales-orders', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/purchase-orders', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/quotations', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/rfqs', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/invoices', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/payments', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/production-orders', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/work-orders', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/job-tickets', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/boms', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/routings', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/plans', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/planning-board', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/karigars', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/metal-accounts', read: P.LedgerRead, write: P.LedgerWrite },
  { prefix: '/accounts', read: P.LedgerRead, write: P.LedgerWrite },
  { prefix: '/journal-entries', read: P.LedgerRead, write: P.LedgerWrite },
  { prefix: '/fiscal-periods', read: P.LedgerRead, write: P.LedgerWrite },
  { prefix: '/reconciliations', read: P.LedgerRead, write: P.LedgerWrite },
  { prefix: '/settlements', read: P.LedgerRead, write: P.LedgerWrite },
  { prefix: '/consumer-orders', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/warehouses', read: P.WarehouseRead, write: P.WarehouseWrite },
  { prefix: '/stock', read: P.WarehouseRead, write: P.WarehouseWrite },
  { prefix: '/lots', read: P.WarehouseRead, write: P.WarehouseWrite },
  { prefix: '/reports', read: P.ReportRead, write: P.ReportWrite },
  { prefix: '/dashboards', read: P.ReportRead, write: P.ReportWrite },
  { prefix: '/documents', read: P.DocumentRead, write: P.DocumentWrite },
  { prefix: '/network', read: P.DiscoveryRead, write: P.DiscoveryWrite },
  { prefix: '/notifications', read: P.OrgRead, write: P.OrgRead },
  { prefix: '/organizations', read: P.OrgRead, write: P.OrgUpdate },
  { prefix: '/api/v1/keifi', read: P.OrderRead, write: P.OrderWrite },
  { prefix: '/api/v1/import', read: P.CatalogRead, write: P.CatalogWrite },
  { prefix: '/api/v1/compliance', read: P.ReportRead, write: P.ReportWrite },
  { prefix: '/audit-events', read: P.ReportRead, write: P.OrgUpdate },
  { prefix: '/outbox-messages', read: P.ReportRead, write: P.OrgUpdate },
  { prefix: '/ops', read: P.OrgRead, write: P.OrgUpdate },
];

function isReadMethod(method: string): boolean {
  return method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
}

/** مجوز لازم برای متد+مسیر؛ null یعنی فقط عضویت فعال کافی است. */
export function requiredPermissionFor(method: string, path: string): AuthorizationPermission | null {
  // عضو/دعوت: تفکیک دقیق‌تر از org:update
  const orgPath = path.startsWith('/organizations/') ? path : '';
  if (orgPath.length > 0) {
    const seg = orgPath.split('/')[3] ?? '';
    if (seg === 'members') {
      if (isReadMethod(method)) {
        return P.MemberRead;
      }
      if (method === 'DELETE') {
        return P.MemberRemove;
      }
      if (method === 'POST' && orgPath.endsWith('/roles') === false && orgPath.includes('/members/') === false) {
        return P.MemberInvite;
      }
      return P.MemberRoleChange;
    }
    if (seg === 'invitations') {
      return isReadMethod(method) ? P.MemberRead : P.MemberInvite;
    }
  }
  let best: DomainPolicy | null = null;
  for (const policy of DOMAIN_POLICIES) {
    if (path === policy.prefix || path.startsWith(policy.prefix + '/') || path.startsWith(policy.prefix)) {
      if (best === null || policy.prefix.length > best.prefix.length) {
        best = policy;
      }
    }
  }
  if (best === null) {
    return isReadMethod(method) ? P.OrgRead : P.OrgUpdate;
  }
  return isReadMethod(method) ? best.read : best.write;
}

function forbidden(code: string, message: string, details?: unknown): { error: { code: string; message: string; details?: unknown } } {
  return { error: { code, message, ...(details !== undefined ? { details } : {}) } };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** ثبت hook کنترل دسترسی. باید بعد از registerAuthGuard و قبل از routeها صدا زده شود. */
export function registerAccessControl(app: FastifyInstance, options: AccessControlOptions): void {
  app.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    request.membership = null;
    if (request.method === 'OPTIONS') {
      return;
    }
    // درخواست ادمین پلتفرم که auth-guard کلید معتبرش را تأیید کرده از عضویت سازمانی مستثناست.
    if (request.platformAdmin === true) {
      return;
    }
    const path = pathOf(request.url);
    if (isExempt(path) || isPublicPath(request.url)) {
      return;
    }
    const rawOrg = request.headers['x-organization-id'];
    if (typeof rawOrg !== 'string' || rawOrg.length === 0) {
      // مسیرهای tenant-required خودشان 400/401 می‌دهند؛ بررسی سازمانی اینجا لازم نیست.
      return;
    }
    if (UUID_RE.test(rawOrg) === false) {
      // tenant-context قبلاً 400 داده است؛ اینجا fail-closed.
      return reply.status(400).send(forbidden('INVALID_ORGANIZATION_ID', 'شناسه سازمان در هدر x-organization-id معتبر نیست.'));
    }
    const userId = request.user?.id;
    if (typeof userId !== 'string' || userId.length === 0) {
      return reply.status(401).send(forbidden('UNAUTHENTICATED', 'کاربر احرازشده الزامی است.'));
    }
    const membership = await options.membershipRepository.findByOrganizationAndUser(rawOrg, userId);
    if (membership === null || membership.status !== 'active') {
      return reply
        .status(403)
        .send(forbidden('FORBIDDEN', 'کاربر عضو فعال این سازمان نیست.'));
    }
    const role = membership.role as AuthorizationRole;
    if (AUTHORIZATION_ROLES.indexOf(role) < 0) {
      return reply.status(403).send(forbidden('FORBIDDEN', 'نقش کاربر در این سازمان معتبر نیست.'));
    }
    const required = requiredPermissionFor(request.method, path);
    if (required !== null && hasAuthorization(role, required) === false) {
      return reply
        .status(403)
        .send(forbidden('FORBIDDEN', 'نقش کاربر مجوز این عملیات را ندارد.', { permission: required, role }));
    }
    request.membership = { organizationId: rawOrg, userId, role };
  });
}
