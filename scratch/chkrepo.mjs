import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/catalog/infrastructure/compliance-listing.repository.ts', 'utf8');
console.log(t.slice(t.indexOf('InMemoryPublicListingRepository'), t.indexOf('InMemoryPublicListingRepository') + 700));
