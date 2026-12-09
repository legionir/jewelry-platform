import fs from 'node:fs';
const P = 'apps/api/src/contexts/catalog/infrastructure/compliance-listing.repository.ts';
let t = fs.readFileSync(P, 'utf8');
const NL = String.fromCharCode(10);
function mustHave(x) { if (!t.includes(x)) throw new Error('missing: ' + x.slice(0,50)); }
// remove wrongly added findById in compliance repo (before its findBySku)
const wrongBlock = '  async findById(id: string): Promise<PublicListing | null> {' + NL + '    return this.store.get(id) ?? null;' + NL + '  }' + NL + NL + '  async findBySku(organizationId: string, skuId: string): Promise<ProductComplianceData | null> {';
if (t.includes(wrongBlock)) {
  t = t.replace(wrongBlock, '  async findBySku(organizationId: string, skuId: string): Promise<ProductComplianceData | null> {');
  console.log('removed misplaced findById');
} else { console.log('misplaced block not found verbatim; searching'); }
// add findById to listing repo (anchor its findBySku)
const anchor = '  async findBySku(organizationId: string, skuId: string): Promise<PublicListing | null> {';
mustHave(anchor);
t = t.replace(anchor, '  async findById(id: string): Promise<PublicListing | null> {' + NL + '    return this.store.get(id) ?? null;' + NL + '  }' + NL + NL + '  ' + anchor.trimStart());
fs.writeFileSync(P, t);
console.log('ok');
