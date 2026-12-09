const BASE = 'http://localhost:3000';
const MFR = '11111111-1111-4111-8111-111111111111';
const RTL = '22222222-2222-4222-8222-222222222222';
const WSL = '33333333-3333-4333-8333-333333333333';
const SUP = '44444444-4444-4434-8444-444444444444';
const PLT = '55555555-5555-4555-8555-555555555555';
const KFI = '66666666-6666-4666-8666-666666666666';
const ACT = '77777777-7777-4777-8777-777777777777';
function H(org) { return { 'Content-Type': 'application/json', 'x-organization-id': org, 'x-user-id': ACT, 'x-actor-id': ACT }; }
const AH = { 'Content-Type': 'application/json', 'x-organization-id': PLT, 'x-platform-key': 'dev-platform-key' };
let ok = 0, fail = 0;
async function call(method, path, headers, body) {
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  if (!res.ok) { fail++; console.log('FAIL', method, path, res.status, text.slice(0, 200)); return null; }
  ok++; return json;
}
const GET = (p, h) => call('GET', p, h);
const POST = (p, h, b) => call('POST', p, h, b);
const PUT = (p, h, b) => call('PUT', p, h, b);
async function main() {
  // 1. plans
  for (const pl of [
    { code: 'BASIC', name: 'پلن پایه', priceRial: 5000000, billingCycle: 'monthly', trialDays: 14, features: ['pos', 'catalog'], limits: { maxUsers: 3 } },
    { code: 'PRO', name: 'پلن حرفه‌ای', priceRial: 15000000, billingCycle: 'monthly', trialDays: 7, features: ['pos', 'catalog', 'keifi', 'reports'], limits: { maxUsers: 10 } },
    { code: 'ENTERPRISE', name: 'پلن سازمانی', priceRial: 45000000, billingCycle: 'yearly', trialDays: 30, features: ['همه'], limits: { maxUsers: 100 } },
  ]) await POST('/plans', { 'Content-Type': 'application/json' }, pl);
  // 2. tenants
  for (const t of [
    { organizationId: MFR, name: 'تولیدی مرکزی تهران', planCode: 'PRO' },
    { organizationId: RTL, name: 'طلافروشی بازار', planCode: 'BASIC' },
    { organizationId: WSL, name: 'پخش عمده زرگر', planCode: 'PRO' },
  ]) await POST('/admin/tenants/sync', AH, t);
  // 3. catalog (as MFR)
  const fam = await POST('/catalog/families', H(MFR), { code: 'GOLD', name: 'طلای زینتی', description: 'خانواده طلا' });
  const d1 = await POST('/catalog/designs', H(MFR), { familyId: fam.id, code: 'RING-CLASSIC', name: 'انگشتر کلاسیک', defaultFineness: 750, defaultWeightG: '5.2' });
  const d2 = await POST('/catalog/designs', H(MFR), { familyId: fam.id, code: 'NECKLACE-PERS', name: 'گردنبند پارسی', defaultFineness: 750, defaultWeightG: '12.8' });
  const skuCodes = ['SKU-RING-750-01', 'SKU-RING-750-02', 'SKU-NECK-750-01', 'SKU-NECK-750-02'];
  const skuIds = [];
  for (let i = 0; i < 4; i++) {
    const s = await POST('/catalog/skus', H(MFR), { designId: (i < 2 ? d1 : d2).id, skuCode: skuCodes[i] });
    if (s) skuIds.push(s.id);
  }
  for (const sid of skuIds) {
    const l = await POST('/catalog/listings', H(MFR), { skuId: sid, publicDescription: 'ویترین عمومی' });
    if (l) await POST('/catalog/listings/' + l.id + '/publish', H(MFR), { visibility: 'public', consentGivenBy: 'seed-demo' });
  }
  // 4. seller profiles
  await PUT('/discovery/seller/profile', H(MFR), { displayName: 'تولیدی مرکزی تهران', city: 'تهران', bio: 'تولیدکننده', capabilities: ['manufacturing'] });
  await PUT('/discovery/seller/profile', H(RTL), { displayName: 'طلافروشی بازار', city: 'تهران', bio: 'خرده‌فروشی', capabilities: ['retail'] });
  await PUT('/discovery/seller/profile', H(WSL), { displayName: 'پخش عمده زرگر', city: 'اصفهان', bio: 'عمده‌فروشی', capabilities: ['wholesale'] });
  // 5a. RFQ flow 1: WSL buyer <- SUP supplier
  const rfq1 = await POST('/rfqs', H(WSL), { code: 'RFQ-001', sourceOrganizationId: SUP, lines: [{ skuId: skuCodes[0], quantity: '10' }] });
  if (rfq1) {
    await POST('/rfqs/' + rfq1.data.id + '/submit', H(WSL), {});
    const qt = await POST('/rfqs/' + rfq1.data.id + '/quotations', H(SUP), { code: 'QT-001', validUntil: '2026-12-31T00:00:00.000Z', lines: [{ skuId: skuCodes[0], quantity: '10', unitPriceRial: '1000000' }] });
    if (qt) {
      await POST('/quotations/' + qt.data.id + '/accept', H(WSL), {});
      const po = await POST('/purchase-orders', H(WSL), { code: 'PO-001', supplierOrganizationId: SUP, sourceQuotationId: qt.data.id, lines: [{ skuId: skuCodes[0], quantity: '10', unitPriceRial: '1000000' }] });
      if (po) await POST('/purchase-orders/' + po.data.id + '/submit', H(WSL), {});
    }
  }
  // 5b. RFQ flow 2: RTL buyer <- WSL supplier (mirror sales order for WSL)
  const rfq2 = await POST('/rfqs', H(RTL), { code: 'RFQ-002', sourceOrganizationId: WSL, lines: [{ skuId: skuCodes[2], quantity: '5' }] });
  if (rfq2) {
    await POST('/rfqs/' + rfq2.data.id + '/submit', H(RTL), {});
    const qt2 = await POST('/rfqs/' + rfq2.data.id + '/quotations', H(WSL), { code: 'QT-002', validUntil: '2026-12-31T00:00:00.000Z', lines: [{ skuId: skuCodes[2], quantity: '5', unitPriceRial: '2500000' }] });
    if (qt2) {
      await POST('/quotations/' + qt2.data.id + '/accept', H(RTL), {});
      const po2 = await POST('/purchase-orders', H(RTL), { code: 'RPO-001', supplierOrganizationId: WSL, sourceQuotationId: qt2.data.id, lines: [{ skuId: skuCodes[2], quantity: '5', unitPriceRial: '2500000' }] });
      if (po2) await POST('/purchase-orders/' + po2.data.id + '/submit', H(RTL), {});
    }
  }
  await POST('/rfqs', H(WSL), { code: 'RFQ-003', sourceOrganizationId: SUP, lines: [{ skuId: skuCodes[1], quantity: '3' }] });
  // 6. production (MFR)
  await POST('/karigars', H(MFR), { code: 'KAR-001', name: 'استاد احمدی', type: 'karigar', phone: '09120000001', skills: ['casting', 'polishing'] });
  await POST('/karigars', H(MFR), { code: 'KAR-002', name: 'استاد کریمی', type: 'karigar', phone: '09120000002', skills: ['setting', 'soldering'] });
  await POST('/karigars', H(MFR), { code: 'KAR-003', name: 'پیمانکار ذوب', type: 'contractor', phone: '09120000003', skills: ['casting'] });
  const mfgIds = [];
  const mfgCodes = ['MFG-001', 'MFG-002', 'MFG-003', 'MFG-004'];
  for (let i = 0; i < 4; i++) {
    const o = await POST('/production-orders', H(MFR), { code: mfgCodes[i], productId: skuCodes[i % 4], quantity: String(10 + i * 5), requestedDate: '2026-02-01', promisedDate: '2026-02-20', priority: i < 2 ? 'high' : 'normal', notes: 'سفارش نمونه' });
    if (o) mfgIds.push(o.data.id);
  }
  if (mfgIds[0]) await POST('/production-orders/' + mfgIds[0] + '/release', H(MFR), {});
  if (mfgIds[1]) await POST('/production-orders/' + mfgIds[1] + '/release', H(MFR), {});
  // 7. keifi (KFI)
  const t1 = await POST('/api/v1/keifi/trade-templates', H(KFI), { code: 'T-SALE', title: 'فروش نقدی' });
  const t2 = await POST('/api/v1/keifi/trade-templates', H(KFI), { code: 'T-CUSTOM', title: 'سفارش ساخت' });
  const tplId = t1 ? t1.template.id : (t2 ? t2.template.id : null);
  if (tplId) {
    const tr1 = await POST('/api/v1/keifi/trades', H(KFI), { template_id: tplId, title: 'معامله فروش گردنبند', declared_weight_g: '12.5', declared_fineness: 750 });
    await POST('/api/v1/keifi/trades', H(KFI), { template_id: tplId, title: 'معامله سفارش انگشتر', declared_weight_g: '5.2', declared_fineness: 750 });
    await POST('/api/v1/keifi/trades', H(KFI), { template_id: tplId, title: 'معامله فروش سکه', declared_weight_g: '8.0', declared_fineness: 900 });
    if (tr1) await POST('/api/v1/keifi/trades/' + tr1.trade.id + '/confirm', H(KFI), { confirmed_by_user_id: ACT });
  }
  const posTypes = ['sale', 'sale', 'sale', 'return'];
  const posAmounts = ['18500000', '9200000', '24300000', '4100000'];
  for (let i = 0; i < 4; i++) await POST('/api/v1/keifi/pos/transactions', H(KFI), { type: posTypes[i], total_amount: posAmounts[i], rate_snapshot: '1.85', items: [] });
  const rp1 = await POST('/api/v1/keifi/repair-orders', H(KFI), { kind: 'repair', title: 'تعمیر زنجیر', weight_g: '8.2', fineness: 750, estimated_cost: '2500000', customer_id: 'CUST-001' });
  await POST('/api/v1/keifi/repair-orders', H(KFI), { kind: 'custom', title: 'ساخت حلقه نامزدی', weight_g: '6.0', fineness: 750, estimated_cost: '18000000', customer_id: 'CUST-002' });
  if (rp1) await POST('/api/v1/keifi/repair-orders/' + rp1.order.id + '/transition', H(KFI), { to: 'in_progress' });
  // 8. retailer (RTL)
  for (const a of ['15200000', '7800000', '31900000']) await POST('/api/v1/keifi/pos/transactions', H(RTL), { type: 'sale', total_amount: a, rate_snapshot: '1.82', items: [] });
  await POST('/api/v1/keifi/repair-orders', H(RTL), { kind: 'repair', title: 'تعویض قفل دستبند', weight_g: '4.1', fineness: 750, estimated_cost: '1200000', customer_id: 'CUST-101' });
  await POST('/api/v1/keifi/repair-orders', H(RTL), { kind: 'custom', title: 'سفارش گوشواره', weight_g: '3.3', fineness: 750, estimated_cost: '9600000', customer_id: 'CUST-102' });
  await POST('/purchase-orders', H(RTL), { code: 'RPO-002', supplierOrganizationId: MFR, lines: [{ skuId: skuCodes[0], quantity: '7', unitPriceRial: '1100000' }] });
  console.log('SEED DONE ok=' + ok + ' fail=' + fail);
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1); });
