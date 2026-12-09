import fs from 'node:fs';
const files = ['apps/api/src/contexts/catalog/application/compliance.ts', 'apps/api/src/contexts/catalog/application/listings.ts', 'apps/api/src/contexts/catalog/infrastructure/compliance-listing.repository.ts', 'apps/api/src/contexts/catalog/catalog-compliance-listings.test.ts', 'apps/api/src/contexts/catalog/domain/product-compliance.ts', 'apps/api/src/contexts/catalog/domain/public-listing.ts'];
for (const f of files) {
  let s = 'MISSING';
  try { s = String(fs.statSync(f).size); } catch (e) { s = 'MISSING'; }
  console.log(f + ': ' + s);
}
