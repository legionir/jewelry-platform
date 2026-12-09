import fs from 'node:fs';
const NL = String.fromCharCode(10);
let d = fs.readFileSync('apps/api/src/contexts/pricing/domain/rate-observation.ts', 'utf8');
function mustHave(t, x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']'); }
mustHave(d, '  approvedBy: string,' + NL + '  now?: Date,');
d = d.replace('  approvedBy: string,' + NL + '  now?: Date,', '  approvedBy: string,');
fs.writeFileSync('apps/api/src/contexts/pricing/domain/rate-observation.ts', d);
let r = fs.readFileSync('apps/api/src/contexts/pricing/presentation/pricing.routes.ts', 'utf8');
mustHave(r, "} from './pricing.schemas.js';");
r = r.replace("import { addRuleSchema, createListSchema, snapshotQuerySchema } from './pricing.schemas.js';",
  "import { addRuleSchema, createListSchema, decimalSchema, snapshotQuerySchema } from './pricing.schemas.js';");
fs.writeFileSync('apps/api/src/contexts/pricing/presentation/pricing.routes.ts', r);
console.log('fixed');
