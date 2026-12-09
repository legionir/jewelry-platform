import fs from 'node:fs';
const NL = String.fromCharCode(10);
const P = 'apps/api/src/contexts/pricing/presentation/pricing.routes.ts';
let r = fs.readFileSync(P, 'utf8');
function mustHave(x) { if (!r.includes(x)) throw new Error('missing: ' + x.slice(0,60)); }
// Deps
mustHave('export interface PricingRoutesDeps {');
r = r.replace('  snapshots: SnapshotRepository;', '  snapshots: SnapshotRepository;' + NL + '  observations?: RateObservationRepository;');
// imports
mustHave("import { snapshotQuerySchema } from './pricing.schemas.js';");
r = r.replace("import { snapshotQuerySchema } from './pricing.schemas.js';",
  "import { recordRateObservationUseCase, approveRateObservationUseCase, rejectRateObservationUseCase, latestValidObservationUseCase } from '../application/observations.js';" + NL +
  "import type { RateObservationRepository } from '../application/observations.js';" + NL +
  "import { InMemoryRateObservationRepository } from '../infrastructure/observation.repository.js';" + NL +
  "import { snapshotQuerySchema } from './pricing.schemas.js';");
// helper + endpoints before final close
const tail = r.lastIndexOf('}');
const add = [
  '',
  '  // fallback مخزن مشاهدات.',
  '  const observationsOf = (): RateObservationRepository =>',
  '    deps.observations ?? new InMemoryRateObservationRepository();',
  '',
  '  // POST /pricing/observations — ثبت مشاهده نرخ.',
  "  app.post('/pricing/observations', async (request, reply) => {",
  '    const body = recordObservationSchema.parse(request.body);',
  '    const observation = await recordRateObservationUseCase(',
  '      { observationRepository: observationsOf(), idGenerator: deps.idGenerator },',
  '      {',
  '        organizationId: body.organizationId ?? orgOf(request),',
  '        metalCode: body.metalCode,',
  '        finenessBasis: body.finenessBasis,',
  '        pricePerGramRial: body.pricePerGramRial,',
  '        sourceCode: body.sourceCode,',
  '        validUntil: body.validUntil === undefined || body.validUntil === null ? null : new Date(body.validUntil),',
  '      },',
  '    );',
  '    reply.code(201);',
  '    return { data: observation };',
  '  });',
  '',
  '  // GET /pricing/observations/latest — جدیدترین مشاهده معتبر.',
  "  app.get('/pricing/observations/latest', async (request) => {",
  '    const q = latestObservationQuerySchema.parse(request.query);',
  '    const observation = await latestValidObservationUseCase(',
  '      { observationRepository: observationsOf(), idGenerator: deps.idGenerator },',
  '      {',
  '        organizationId: q.organizationId ?? orgOf(request),',
  '        metalCode: q.metalCode,',
  '        at: q.at === undefined ? deps.clock.now() : new Date(q.at),',
  '      },',
  '    );',
  '    return { data: observation };',
  '  });',
  '',
  '  // POST /pricing/observations/:id/approve — تأیید مشاهده نرخ.',
  "  app.post('/pricing/observations/:id/approve', async (request) => {",
  '    const { id } = request.params as { id: string };',
  '    const observation = await approveRateObservationUseCase(',
  '      { observationRepository: observationsOf(), idGenerator: deps.idGenerator },',
  '      { id, approvedBy: approvedByOf(request) },',
  '    );',
  '    return { data: observation };',
  '  });',
  '',
  '  // POST /pricing/observations/:id/reject — رد مشاهده نرخ.',
  "  app.post('/pricing/observations/:id/reject', async (request) => {",
  '    const { id } = request.params as { id: string };',
  '    const observation = await rejectRateObservationUseCase(',
  '      { observationRepository: observationsOf(), idGenerator: deps.idGenerator },',
  '      { id },',
  '    );',
  '    return { data: observation };',
  '  });',
].join(NL);
r = r.slice(0, tail) + add + NL + r.slice(tail);
// snapshot route: pass rateObservationId
mustHave('      at: q.at === undefined ? deps.clock.now() : new Date(q.at),');
r = r.replace('      at: q.at === undefined ? deps.clock.now() : new Date(q.at),',
  '      at: q.at === undefined ? deps.clock.now() : new Date(q.at),' + NL + '      rateObservationId: q.rateObservationId,');
// schemas + approvedBy helper before register fn
const regSig = 'export function registerPricingRoutes(';
mustHave(regSig);
const helpers = [
  '/** schema ثبت مشاهده نرخ. */',
  'const recordObservationSchema = z.object({',
  '  organizationId: z.string().min(1).nullable().optional(),',
  '  metalCode: z.string().min(1).max(16),',
  '  finenessBasis: z.number().int().min(1).max(1000),',
  '  pricePerGramRial: decimalSchema,',
  '  sourceCode: z.string().min(1).max(64),',
  '  validUntil: z.string().datetime().nullable().optional(),',
  '});',
  '',
  '/** schema جدیدترین مشاهده معتبر. */',
  'const latestObservationQuerySchema = z.object({',
  '  organizationId: z.string().min(1).nullable().optional(),',
  '  metalCode: z.string().min(1).max(16),',
  '  at: z.string().datetime().optional(),',
  '});',
  '',
  '/** تأییدکننده از هدر موقت x-user-id. */',
  'function approvedByOf(request: { headers: Record<string, unknown> }): string {',
  "  const h = request.headers['x-user-id'];",
  "  if (typeof h !== 'string' || h.length === 0) throw new PricingError('APPROVER_REQUIRED', 'شناسه تأییدکننده الزامی است.', 401);",
  '  return h;',
  '}',
  '',
].join(NL);
// zod import?
if (!r.includes("from 'zod'")) {
  mustHave('import type { FastifyInstance }');
  r = r.replace("import type { FastifyInstance } from 'fastify';", "import type { FastifyInstance } from 'fastify';" + NL + "import { z } from 'zod';");
}
r = r.replace(regSig, helpers + regSig);
fs.writeFileSync(P, r);
// schemas: snapshot rateObservationId
const S = 'apps/api/src/contexts/pricing/presentation/pricing.schemas.ts';
let s = fs.readFileSync(S, 'utf8');
if (!s.includes('rateObservationId')) {
  s = s.replace('  at: z.string().datetime().optional(),', '  at: z.string().datetime().optional(),' + NL + '  rateObservationId: z.string().min(1).nullable().optional(),');
  fs.writeFileSync(S, s);
}
console.log('pricing routes patched');
