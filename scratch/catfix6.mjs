import fs from 'node:fs';
const NL = String.fromCharCode(10);
const P = 'apps/api/src/contexts/catalog/presentation/catalog.routes.ts';
let t = fs.readFileSync(P, 'utf8');
function mustHave(x) { if (!t.includes(x)) throw new Error('missing: ' + x.slice(0,60)); }
const anchor = "import { getPrivateCatalog } from '../application/get-private-catalog.js';";
mustHave(anchor);
const add = [
  "import { getComplianceDataUseCase, rejectComplianceDataUseCase, upsertComplianceDataUseCase, verifyComplianceDataUseCase } from '../application/compliance.js';",
  "import type { ComplianceDataRepository } from '../application/compliance.js';",
  "import { createListingUseCase, listListingsUseCase, publishListingUseCase, unpublishListingUseCase } from '../application/listings.js';",
  "import type { PublicListingRepository } from '../application/listings.js';",
  "import { InMemoryComplianceDataRepository, InMemoryPublicListingRepository } from '../infrastructure/compliance-listing.repository.js';",
  "import { ListingVisibility } from '../domain/public-listing.js';",
].join(NL);
if (t.includes('compliance-listing.repository')) throw new Error('already added');
t = t.replace(anchor, anchor + NL + add);
// remove unused unpublish schema
const unpub = "/** schema \u0644\u063a\u0648 \u0627\u0646\u062a\u0634\u0627\u0631 \u0622\u06af\u0647\u06cc. */" + NL + 'const unpublishListingBodySchema = z.object({' + NL + '  skuId: z.string().min(1),' + NL + '});' + NL + NL;
if (t.includes('unpublishListingBodySchema')) {
  // find and remove its definition block
  const i = t.indexOf('const unpublishListingBodySchema');
  const j = t.indexOf('});', i) + 3;
  // include preceding comment line
  let k = i;
  const c = t.lastIndexOf('/**', i);
  if (c >= 0 && c > t.lastIndexOf('\n', i) - 200) k = c;
  t = t.slice(0, k) + t.slice(j);
  // also remove trailing blank line dup
  console.log('unpublish schema removed');
} else console.log('unpublish schema already gone');
fs.writeFileSync(P, t);
console.log('imports fixed');
