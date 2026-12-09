const BASE = 'http://localhost:3000';
const MFR = '11111111-1111-4111-8111-111111111111';
const KFI = '66666666-6666-4666-8666-666666666666';
const ACT = '77777777-7777-4777-8777-777777777777';
function H(org) { return { 'Content-Type': 'application/json', 'x-organization-id': org, 'x-user-id': ACT, 'x-actor-id': ACT }; }
async function call(method, path, headers, body) {
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  if (!res.ok) { console.log('FAIL', method, path, res.status, text.slice(0, 160)); return null; }
  return json;
}
async function main() {
  const ls = await call('GET', '/catalog/listings', H(MFR));
  for (const l of (ls ? ls.data : [])) await call('POST', '/catalog/listings/' + l.id + '/publish', H(MFR), { visibility: 'public', consentGivenBy: 'seed-demo' });
  const codes = ['MFG-001', 'MFG-002', 'MFG-003', 'MFG-004'];
  const skus = ['SKU-RING-750-01', 'SKU-RING-750-02', 'SKU-NECK-750-01', 'SKU-NECK-750-02'];
  const ids = [];
  for (let i = 0; i < 4; i++) {
    const o = await call('POST', '/production-orders', H(MFR), { code: codes[i], productId: skus[i], quantity: String(10 + i * 5), requestedDate: '2026-02-01T00:00:00.000Z', promisedDate: '2026-02-20T00:00:00.000Z', priority: i < 2 ? 'high' : 'normal', notes: 'سفارش نمونه' });
    if (o) ids.push(o.data.id);
  }
  if (ids[0]) await call('POST', '/production-orders/' + ids[0] + '/release', H(MFR), {});
  if (ids[1]) await call('POST', '/production-orders/' + ids[1] + '/release', H(MFR), {});
  const tr = await call('GET', '/api/v1/keifi/trades', H(KFI));
  if (tr && tr.items && tr.items[0]) await call('POST', '/api/v1/keifi/trades/' + tr.items[0].id + '/deliveries', H(KFI), { weight_g: '12.5', fineness: 750 });
  console.log('FIX DONE');
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1); });
