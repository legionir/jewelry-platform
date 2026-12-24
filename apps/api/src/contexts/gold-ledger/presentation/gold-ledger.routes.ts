/**
 * Gold Ledger context — لایه presentation (Fastify routes).
 *
 * هر route فقط ورودی HTTP را اعتبارسنجی می‌کند، use case را فراخوانی می‌کند
 * و پاسخ استاندارد {data} را برمی‌گرداند. خطاها با کدهای دامنه‌ای
 * (METAL_ACCOUNT_NOT_FOUND، INVALID_FINENESS، ALREADY_REVERSED و ...) منتشر می‌شوند.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';

import { GoldLedgerError } from '../domain/errors.js';
import { UnauthorizedError } from '../../shared/domain/errors.js';

import type {
  CreateMetalAccountDeps,
  GetBalanceDeps,
  GetMetalAccountDeps,
  ListMetalAccountsDeps,
  PostMovementDeps,
  ReverseMovementDeps,
} from '../application/index.js';
import {
  createMetalAccountUseCase,
  getBalance,
  getMetalAccount,
  listMetalAccounts,
  listMovements,
  postMovement,
  reverseMovement,
} from '../application/index.js';

/** ورودی ساخت حساب فلز. */
const createMetalAccountSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(2).max(200),
  metal: z.enum(['gold', 'silver', 'platinum']),
  fineness: z.number().int().min(1).max(1000),
  isActive: z.boolean().optional(),
});

/** ورودی ثبت حرکت فلز. */
const postMovementSchema = z.object({
  direction: z.enum(['debit', 'credit']),
  weightG: z.string().regex(/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/),
  fineness: z.number().int().min(1).max(1000),
  reason: z.string().min(1).max(64),
  referenceType: z.string().min(1).max(64),
  referenceId: z.string().max(255).nullable().optional(),
  postedBy: z.string().min(1).max(255).optional(),
  idempotencyKey: z.string().min(1).max(128).optional(),
});

/** ورودی معکوس کردن یک حرکت. */
const reverseMovementSchema = z.object({
  postedBy: z.string().min(1).max(255).optional(),
});

/** استخراج شناسه سازمان جاری از هدر x-organization-id (tenant isolation). */
function currentOrganizationId(request: { headers: Record<string, unknown> }): string {
  const raw = request.headers['x-organization-id'];
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new UnauthorizedError('هدر x-organization-id الزامی است.');
  }
  return raw;
}

/** وابستگی‌های routeهای Gold Ledger. */
export interface GoldLedgerRoutesDeps extends GetBalanceDeps, GetMetalAccountDeps, ListMetalAccountsDeps, PostMovementDeps, ReverseMovementDeps {
  createMetalAccountDeps: CreateMetalAccountDeps;
}

/** ثبت routeهای Gold Ledger روی یک Fastify instance. */
export function registerGoldLedgerRoutes(app: FastifyInstance, deps: GoldLedgerRoutesDeps): void {
  app.post('/metal-accounts', async (request, reply) => {
    const parsed = createMetalAccountSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    const account = await createMetalAccountUseCase(deps.createMetalAccountDeps, {
      organizationId: currentOrganizationId(request),
      code: parsed.data.code,
      name: parsed.data.name,
      metal: parsed.data.metal,
      fineness: parsed.data.fineness,
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
    });
    reply.code(201);
    return { data: account };
  });

  app.get('/metal-accounts', async (request) => {
    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const accounts = await listMetalAccounts(
      { metalAccountRepository: deps.metalAccountRepository },
      { organizationId: currentOrganizationId(request) },
    );
    const page = sliceList(accounts, query);
    return {
      data: page.items,
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      hasMore: page.hasMore,
    };
  });

  app.get<{ Params: { id: string } }>('/metal-accounts/:id', async (request, reply) => {
    try {
      const result = await getMetalAccount(
        { metalAccountRepository: deps.metalAccountRepository, metalMovementRepository: deps.metalMovementRepository },
        { organizationId: currentOrganizationId(request), accountId: request.params.id },
      );
      return { data: result };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/metal-accounts/:id/movements', async (request, reply) => {
    const parsed = postMovementSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    const rawHeaderKey = request.headers['idempotency-key'];
    const headerKey = typeof rawHeaderKey === 'string' ? rawHeaderKey : undefined;
    const bodyKey = parsed.data.idempotencyKey;
    if (rawHeaderKey !== undefined && headerKey === undefined) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'هدر Idempotency-Key نامعتبر است.' } };
    }
    if (headerKey !== undefined && bodyKey !== undefined && headerKey !== bodyKey) {
      reply.code(400);
      return { error: { code: 'IDEMPOTENCY_KEY_MISMATCH', message: 'کلید بدنه و هدر یکسان نیست.' } };
    }
    const idempotencyKey = bodyKey ?? headerKey;
    if (idempotencyKey === undefined || idempotencyKey.length === 0 || idempotencyKey.length > 128) {
      reply.code(400);
      return { error: { code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'هدر یا فیلد Idempotency-Key الزامی است.' } };
    }
    try {
      const movement = await postMovement(
        {
          metalAccountRepository: deps.metalAccountRepository,
          metalMovementRepository: deps.metalMovementRepository,
          idGenerator: deps.idGenerator,
        },
        {
          organizationId: currentOrganizationId(request),
          accountId: request.params.id,
          direction: parsed.data.direction,
          weightG: parsed.data.weightG,
          fineness: parsed.data.fineness,
          reason: parsed.data.reason,
          referenceType: parsed.data.referenceType,
          referenceId: parsed.data.referenceId ?? null,
          idempotencyKey,
          ...(parsed.data.postedBy !== undefined ? { postedBy: parsed.data.postedBy } : {}),
        },
      );
      reply.code(201);
      return { data: movement };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/metal-movements/:id/reverse', async (request, reply) => {
    const parsed = reverseMovementSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      reply.code(400);
      return { error: { code: 'VALIDATION_ERROR', message: 'درخواست نامعتبر است.' } };
    }
    try {
      const reversal = await reverseMovement(
        { metalMovementRepository: deps.metalMovementRepository, idGenerator: deps.idGenerator },
        {
          organizationId: currentOrganizationId(request),
          movementId: request.params.id,
          ...(parsed.data.postedBy !== undefined ? { postedBy: parsed.data.postedBy } : {}),
        },
      );
      reply.code(201);
      return { data: reversal };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  app.get<{ Params: { id: string } }>('/metal-accounts/:id/movements', async (request, reply) => {
    try {
      const movements = await listMovements(
        { metalMovementRepository: deps.metalMovementRepository },
        { organizationId: currentOrganizationId(request), accountId: request.params.id },
      );
      return { data: movements };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });

  app.get<{ Params: { id: string } }>('/metal-accounts/:id/balance', async (request, reply) => {
    try {
      const balance = await getBalance(
        { metalAccountRepository: deps.metalAccountRepository, metalMovementRepository: deps.metalMovementRepository },
        { organizationId: currentOrganizationId(request), accountId: request.params.id },
      );
      return { data: balance };
    } catch (error) {
      return handleDomainError(error, reply);
    }
  });
}

/** نگاشت خطاهای دامنه به پاسخ HTTP. */
function handleDomainError(error: unknown, reply: { code: (status: number) => unknown }): { error: { code: string; message: string } } {
  if (error instanceof GoldLedgerError) {
    reply.code(error.statusCode);
    return { error: { code: error.code, message: error.message } };
  }
  throw error;
}
