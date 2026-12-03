import type { FastifyInstance, FastifySchema } from 'fastify';

export interface DependencyCheck {
  status: 'up' | 'down';
  latencyMs: number;
}

export type DependencyName = 'db' | 'redis' | 's3';

export type DependencyProbe = () => Promise<void>;

const CHECK_TIMEOUT_MS = 2000;

const probes = new Map<DependencyName, DependencyProbe>();

/** ثبت probe یک وابستگی (در فازهای بعدی DB/Redis/S3 واقعی متصل می‌شود). */
export function registerDependencyProbe(name: DependencyName, probe: DependencyProbe): void {
  probes.set(name, probe);
}

async function runCheck(name: DependencyName): Promise<DependencyCheck> {
  const probe = probes.get(name);
  const startedAt = Date.now();

  if (!probe) {
    return { status: 'down', latencyMs: Date.now() - startedAt };
  }

  try {
    await Promise.race([
      probe(),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(`${name} check timed out`)), CHECK_TIMEOUT_MS);
      }),
    ]);
    return { status: 'up', latencyMs: Date.now() - startedAt };
  } catch {
    return { status: 'down', latencyMs: Date.now() - startedAt };
  }
}

const healthzSchema: FastifySchema = {
  operationId: 'getHealthz',
  summary: 'بررسی سلامت سرویس',
  description: 'بررسی اینکه سرویس API در دسترس است یا خیر.',
  tags: ['health'],
  response: {
    200: {
      type: 'object',
      properties: {
        status: { type: 'string', const: 'ok' },
        service: { type: 'string' },
        version: { type: 'string' },
        uptimeSeconds: { type: 'number' },
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  },
};

export function registerHealthRoutes(app: FastifyInstance): void {
  app.get(
    '/healthz',
    {
      schema: healthzSchema,
    },
    async () => ({
      status: 'ok',
      service: 'jip-api',
      version: '0.1.0',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    }),
  );

  app.get('/readyz', async (_request, reply) => {
    const names: DependencyName[] = ['db', 'redis', 's3'];
    const results = await Promise.all(names.map((name) => runCheck(name)));

    const checks = names.reduce<Record<DependencyName, DependencyCheck>>(
      (acc, name, index) => {
        acc[name] = results[index];
        return acc;
      },
      {} as Record<DependencyName, DependencyCheck>,
    );

    const allUp = results.every((result) => result.status === 'up');
    const statusCode = allUp ? 200 : 503;

    return reply.status(statusCode).send({
      status: allUp ? 'ok' : 'down',
      service: 'jip-api',
      checks,
      timestamp: new Date().toISOString(),
    });
  });
}
