import fs from 'node:fs';
const NL = String.fromCharCode(10);
function mustHave(t, x, w) { if (!t.includes(x)) throw new Error('missing[' + w + ']'); }
// app: drop unused ListingError
let app = fs.readFileSync('apps/api/src/contexts/catalog/application/listings.ts', 'utf8');
app = app.replace("import { ListingError, ListingNotFoundError } from '../domain/public-listing.js';", "import { ListingNotFoundError } from '../domain/public-listing.js';");
fs.writeFileSync('apps/api/src/contexts/catalog/application/listings.ts', app);
// routes: publish/unpublish by path id
let r = fs.readFileSync('apps/api/src/contexts/catalog/presentation/catalog.routes.ts', 'utf8');
mustHave(r, "  app.post('/catalog/listings/:id/publish'", 'pub');
r = r.replace('      skuId: body.skuId,' + NL + '      visibility: body.visibility,', '      listingId: id,' + NL + '      visibility: body.visibility,');
r = r.replace("  app.post('/catalog/listings/:id/unpublish', async (request) => {" + NL + '    const { id } = request.params as { id: string };' + NL + '    const body = unpublishListingBodySchema.parse(request.body);' + NL + '    const listing = await unpublishListingUseCase(listingDepsOf(deps), {' + NL + '      organizationId: currentOrganizationId(request),' + NL + '      skuId: body.skuId,' + NL + '    });' + NL + '    void id;',
  "  app.post('/catalog/listings/:id/unpublish', async (request) => {" + NL + '    const { id } = request.params as { id: string };' + NL + '    const listing = await unpublishListingUseCase(listingDepsOf(deps), {' + NL + '      organizationId: currentOrganizationId(request),' + NL + '      listingId: id,' + NL + '    });');
// publish route: remove void id + skuId already replaced
r = r.replace('    });' + NL + '    void id;' + NL + '    return { data: listing };' + NL + '  });' + NL + NL + "  // POST /catalog/listings/:id/unpublish", '    });' + NL + '    return { data: listing };' + NL + '  });' + NL + NL + "  // POST /catalog/listings/:id/unpublish");
// schemas: publish without skuId; unpublish schema unused now -> drop usage
r = r.replace('const publishListingBodySchema = z.object({' + NL + '  skuId: z.string().min(1),' + NL, 'const publishListingBodySchema = z.object({' + NL);
r = r.replace('/** schema لغو انتشار آگهی. */' + NL + 'const unpublishListingBodySchema = z.object({' + NL + '  skuId: z.string().min(1),' + NL + '});' + NL + NL, '');
fs.writeFileSync('apps/api/src/contexts/catalog/presentation/catalog.routes.ts', r);
// test: use listingId
let t = fs.readFileSync('apps/api/src/contexts/catalog/catalog-compliance-listings.test.ts', 'utf8');
mustHave(t, 'visibility: ListingVisibility.Public, consentGivenBy:', 't');
t = t.replace('    await createListingUseCase(deps, { organizationId: \'org-1\', skuId: \'sku-1\' });' + NL + '    await expect(' + NL + '      publishListingUseCase(deps, { organizationId: \'org-1\', skuId: \'sku-1\', visibility: ListingVisibility.Public, consentGivenBy: \'  \' }),', '    const draft = await createListingUseCase(deps, { organizationId: \'org-1\', skuId: \'sku-1\' });' + NL + '    await expect(' + NL + '      publishListingUseCase(deps, { organizationId: \'org-1\', listingId: draft.id, visibility: ListingVisibility.Public, consentGivenBy: \'  \' }),');
t = t.replace('    await createListingUseCase(deps, { organizationId: \'org-1\', skuId: \'sku-1\' });' + NL + '    const pub = await publishListingUseCase(deps, {' + NL + "      organizationId: 'org-1', skuId: 'sku-1', visibility: ListingVisibility.Public, consentGivenBy: 'owner-1'," + NL + '    });', '    const draft2 = await createListingUseCase(deps, { organizationId: \'org-1\', skuId: \'sku-1\' });' + NL + '    const pub = await publishListingUseCase(deps, {' + NL + "      organizationId: 'org-1', listingId: draft2.id, visibility: ListingVisibility.Public, consentGivenBy: 'owner-1'," + NL + '    });');
t = t.replace("    const unpub = await unpublishListingUseCase(deps, { organizationId: 'org-1', skuId: 'sku-1' });", "    const unpub = await unpublishListingUseCase(deps, { organizationId: 'org-1', listingId: draft2.id });");
fs.writeFileSync('apps/api/src/contexts/catalog/catalog-compliance-listings.test.ts', t);
console.log('routes+test by-id done');
