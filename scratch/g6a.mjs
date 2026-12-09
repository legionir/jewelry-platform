import fs from 'node:fs';
const NL = String.fromCharCode(10);
function mustHave(t, x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']'); }
// app: typed not-found
let a = fs.readFileSync('apps/api/src/contexts/pricing/application/observations.ts', 'utf8');
mustHave(a, "} from '../domain/rate-observation.js';", 'imp');
a = a.replace("} from '../domain/rate-observation.js';", "} from '../domain/rate-observation.js';" + NL + "import { DocumentNotFoundError } from '../domain/errors.js';");
a = a.split("throw new Error('RATE_OBSERVATION_NOT_FOUND');").join("throw new DocumentNotFoundError('RateObservation', input.id);");
fs.writeFileSync('apps/api/src/contexts/pricing/application/observations.ts', a);
// domain pricing.ts: snapshot rateObservationId
let p = fs.readFileSync('apps/api/src/contexts/pricing/domain/pricing.ts', 'utf8');
mustHave(p, '  readonly snapshotAt: Date;', 'snap');
p = p.replace('  readonly snapshotAt: Date;', '  readonly snapshotAt: Date;' + NL + '  /** شناسه مشاهده نرخ مبنا (اختیاری؛ DATA_MODEL section 7). */' + NL + '  readonly rateObservationId: string | null;');
mustHave(p, 'export function snapshotRule(rule: PricingRule, input: { id: string; now: Date }): PriceSnapshot {', 'fn');
p = p.replace('export function snapshotRule(rule: PricingRule, input: { id: string; now: Date }): PriceSnapshot {',
  'export function snapshotRule(rule: PricingRule, input: { id: string; now: Date; rateObservationId?: string | null }): PriceSnapshot {');
mustHave(p, '    unitPriceRial: rule.unitPriceRial, snapshotAt: input.now,', 'body');
p = p.replace('    unitPriceRial: rule.unitPriceRial, snapshotAt: input.now,',
  '    unitPriceRial: rule.unitPriceRial, snapshotAt: input.now,' + NL + '    rateObservationId: input.rateObservationId ?? null,');
fs.writeFileSync('apps/api/src/contexts/pricing/domain/pricing.ts', p);
// application pricing.ts passthrough
let u = fs.readFileSync('apps/api/src/contexts/pricing/application/pricing.ts', 'utf8');
mustHave(u, '  organizationId: string; priceListId: string; skuId: string; at: Date;', 'sig');
u = u.replace('  organizationId: string; priceListId: string; skuId: string; at: Date;',
  '  organizationId: string; priceListId: string; skuId: string; at: Date; rateObservationId?: string | null | undefined;');
mustHave(u, 'const snap = snapshotRule(rule, { id: deps.idGenerator.generate(), now: deps.clock.now() });', 'call');
u = u.replace('const snap = snapshotRule(rule, { id: deps.idGenerator.generate(), now: deps.clock.now() });',
  'const snap = snapshotRule(rule, { id: deps.idGenerator.generate(), now: deps.clock.now(), rateObservationId: input.rateObservationId ?? null });');
fs.writeFileSync('apps/api/src/contexts/pricing/application/pricing.ts', u);
console.log('snapshot wiring done');
