import fs from 'node:fs';
const P = 'apps/api/src/contexts/catalog/catalog-compliance-listings.test.ts';
let t = fs.readFileSync(P, 'utf8');
const NL = String.fromCharCode(10);
function mustHave(x) { if (!t.includes(x)) throw new Error('missing: ' + x.slice(0,60)); }
mustHave("import { ListingVisibility } from './domain/public-listing.js';");
t = t.replace("import { ListingVisibility } from './domain/public-listing.js';",
  "import { ListingVisibility } from './domain/public-listing.js';" + NL + "import type { SkuRepository } from './application/ports.js';");
mustHave('const skuRepository = {');
t = t.replace('};' + NL + 'const idGenerator', '} as unknown as SkuRepository;' + NL + 'const idGenerator');
fs.writeFileSync(P, t);
console.log('test stub typed');
