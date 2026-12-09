import fs from 'node:fs';
const NL = String.fromCharCode(10);
// repo: add findById
let repo = fs.readFileSync('apps/api/src/contexts/catalog/infrastructure/compliance-listing.repository.ts', 'utf8');
function mustHave(t, x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']'); }
mustHave(repo, '  async findBySku(', 'repo');
repo = repo.replace('  async findBySku(', '  async findById(id: string): Promise<PublicListing | null> {' + NL + '    return this.store.get(id) ?? null;' + NL + '  }' + NL + NL + '  async findBySku(');
fs.writeFileSync('apps/api/src/contexts/catalog/infrastructure/compliance-listing.repository.ts', repo);
// app listings: by listingId
let app = fs.readFileSync('apps/api/src/contexts/catalog/application/listings.ts', 'utf8');
mustHave(app, 'export interface PublicListingRepository {', 'port');
app = app.replace('  findBySku(organizationId: string, skuId: string): Promise<PublicListing | null>;',
  '  findById(id: string): Promise<PublicListing | null>;' + NL + '  findBySku(organizationId: string, skuId: string): Promise<PublicListing | null>;');
const pubFn = app.indexOf('/** انتشار آگهی با consent مالک داده. */');
const unpFn = app.indexOf('/** لغو انتشار آگهی. */');
if (pubFn < 0 || unpFn < 0) throw new Error('usecase anchors missing');
const pubEnd = app.indexOf('/** فهرست آگهی‌های سازمان. */');
const newPubUnp = '/** انتشار آگهی با consent مالک داده. */' + NL +
  'export async function publishListingUseCase(' + NL +
  '  deps: ListingDeps,' + NL +
  '  input: { organizationId: string; listingId: string; visibility: ListingVisibilityType; consentGivenBy: string },' + NL +
  '): Promise<PublicListing> {' + NL +
  '  const existing = await deps.listingRepository.findById(input.listingId);' + NL +
  '  if (existing === null || existing.organizationId !== input.organizationId) {' + NL +
  "    throw new ListingNotFoundError(input.listingId);" + NL +
  '  }' + NL +
  '  return deps.listingRepository.update(' + NL +
  '    publishListing(existing, { visibility: input.visibility, consentGivenBy: input.consentGivenBy }),' + NL +
  '  );' + NL +
  '}' + NL + NL +
  '/** لغو انتشار آگهی. */' + NL +
  'export async function unpublishListingUseCase(' + NL +
  '  deps: ListingDeps,' + NL +
  '  input: { organizationId: string; listingId: string },' + NL +
  '): Promise<PublicListing> {' + NL +
  '  const existing = await deps.listingRepository.findById(input.listingId);' + NL +
  '  if (existing === null || existing.organizationId !== input.organizationId) {' + NL +
  "    throw new ListingNotFoundError(input.listingId);" + NL +
  '  }' + NL +
  '  return deps.listingRepository.update(unpublishListing(existing));' + NL +
  '}' + NL + NL;
app = app.slice(0, pubFn) + newPubUnp + app.slice(pubEnd);
// import ListingNotFoundError from domain
mustHave(app, "import { SkuNotFoundError } from '../domain/errors.js';", 'skimp');
app = app.replace("import { SkuNotFoundError } from '../domain/errors.js';",
  "import { SkuNotFoundError } from '../domain/errors.js';" + NL + "import { ListingError, ListingNotFoundError } from '../domain/public-listing.js';");
// remove now-duplicate ListingVisibility value import? keep. ensure ListingError used
mustHave(app, 'ListingNotFoundError', 'use');
fs.writeFileSync('apps/api/src/contexts/catalog/application/listings.ts', app);
// domain: add ListingNotFoundError
let dom = fs.readFileSync('apps/api/src/contexts/catalog/domain/public-listing.ts', 'utf8');
mustHave(dom, '/** خطای آگهی انتشار. */', 'derr');
dom = dom.replace('/** خطای آگهی انتشار. */', '/** آگهی یافت نشد. */' + NL + 'export class ListingNotFoundError extends CatalogError {' + NL + '  constructor(id: string) {' + NL + "    super('LISTING_NOT_FOUND', \u0622\u06af\u0647\u06cc \u06cc\u0627\u0641\u062a \u0646\u0634\u062f: \u200e' + id, 404);" + NL + '  }' + NL + '}' + NL + NL + '/** خطای آگهی انتشار. */');
fs.writeFileSync('apps/api/src/contexts/catalog/domain/public-listing.ts', dom);
console.log('by-id refactor done');
