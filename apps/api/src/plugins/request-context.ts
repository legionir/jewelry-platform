import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';

export interface TenantContext {
  organizationId: string | null;
  userId: string | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    requestId: string;
    correlationId: string;
    tenant: TenantContext;
  }
}

const CORRELATION_HEADER = 'x-correlation-id';

export function registerRequestContext(app: FastifyInstance): void {
  app.addHook('onRequest', async (request: FastifyRequest, reply) => {
    const incoming = request.headers[CORRELATION_HEADER];
    const correlationId =
      typeof incoming === 'string' && incoming.length > 0 ? incoming : randomUUID();

    request.correlationId = correlationId;
    request.requestId = request.id;
    request.tenant = { organizationId: null, userId: null };
    request.log = request.log.child({ requestId: request.requestId, correlationId });
    reply.header(CORRELATION_HEADER, correlationId);
  });
}
