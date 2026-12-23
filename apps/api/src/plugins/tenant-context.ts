/**
 * @jip/api — Fastify plugin: tenant context per request.
 *
 * در هر request، شناسه سازمان را از هدر `x-organization-id` می‌خواند،
 * UUID را اعتبارسنجی می‌کند و در transaction-local context (AsyncLocalStorage)
 * ذخیره می‌کند. در پایان request، context پاک می‌شود تا بین requestها نشت نکند.
 *
 * این plugin trx-local است: context فقط در طول async chain یک request
 * در دسترس است و بین requestها به‌صورت global نگه نمی‌رود.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { assertUuid, setTenantContext } from '@jip/database';
import { DomainError } from './error-handler.js';

/** ثبت hookهای tenant context رویinstance Fastify. */
export function registerTenantContext(app: FastifyInstance): void {
  app.addHook('onRequest', async (request: FastifyRequest) => {
    const raw = request.headers['x-organization-id'];
    const organizationId = typeof raw === 'string' ? raw : null;

    if (organizationId !== null) {
      try {
        assertUuid(organizationId);
      } catch {
        throw new DomainError('INVALID_ORGANIZATION_ID', 'شناسه سازمان در هدر x-organization-id معتبر نیست.', 400);
      }
    }

    setTenantContext(organizationId);
  });

  app.addHook('onResponse', async (_request: FastifyRequest) => {
    setTenantContext(null);
  });
}
