import fs from 'node:fs';
const NL = String.fromCharCode(10);
const P = 'apps/api/src/routes/index.ts';
let w = fs.readFileSync(P, 'utf8');
function mustHave(x) { if (!w.includes(x)) throw new Error('missing: ' + x.slice(0,60)); }
mustHave('    variantRepository: new InMemoryVariantRepository(),');
w = w.replace('    variantRepository: new InMemoryVariantRepository(),',
  '    variantRepository: new InMemoryVariantRepository(),' + NL +
  '    complianceRepository: new InMemoryComplianceDataRepository(),' + NL +
  '    listingRepository: new InMemoryPublicListingRepository(),');
mustHave("} from '../contexts/catalog/infrastructure/in-memory.repositories.js';");
w = w.replace("} from '../contexts/catalog/infrastructure/in-memory.repositories.js';",
  "} from '../contexts/catalog/infrastructure/in-memory.repositories.js';" + NL +
  "import { InMemoryComplianceDataRepository, InMemoryPublicListingRepository } from '../contexts/catalog/infrastructure/compliance-listing.repository.js';");
fs.writeFileSync(P, w);
console.log('catalog wiring done');
