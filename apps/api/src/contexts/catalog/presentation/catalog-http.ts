/**
 * Catalog context — کمک‌تابع‌های HTTP مشترک routeهای catalog.
 *
 * currentOrganizationId از catalog.routes.ts به اینجا منتقل شده تا
 * catalog-taxonomy.routes.ts هم از همان منطق استفاده کند (line gate).
 */

import { UnauthorizedError } from '../../shared/domain/errors.js';

/** استخراج شناسه سازمان جاری از هدر (تا P3.10). */
export function currentOrganizationId(request: { headers: Record<string, unknown> }): string {
  const raw = request.headers['x-organization-id'];
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new UnauthorizedError('هدر x-organization-id الزامی است.');
  }
  return raw;
}
