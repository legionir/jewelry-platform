import fs from 'node:fs';
const NL = String.fromCharCode(10);
const P = 'apps/api/src/contexts/catalog/presentation/catalog.routes.ts';
let t = fs.readFileSync(P, 'utf8');
function mustHave(x) { if (!t.includes(x)) throw new Error('missing: ' + x.slice(0,60)); }
const anchor = "  // POST /catalog/listings — \u0633\u0627\u062e\u062a \u0622\u06af\u0647\u06cc \u062e\u0635\u0648\u0635\u06cc \u0628\u0631\u0627\u06cc SKU.";
mustHave(anchor);
const ep = [
  '  // POST /catalog/skus/:id/compliance/reject — رد رکورد انطباق.',
  "  app.post('/catalog/skus/:id/compliance/reject', async (request) => {",
  '    const { id } = request.params as { id: string };',
  '    const record = await rejectComplianceDataUseCase(complianceDepsOf(deps), {',
  '      organizationId: currentOrganizationId(request),',
  '      skuId: id,',
  '    });',
  '    return { data: record };',
  '  });',
  '',
].join(NL);
t = t.replace(anchor, ep + anchor);
fs.writeFileSync(P, t);
console.log('reject endpoint added');
