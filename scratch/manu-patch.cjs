const fs = require('fs');
const path = require('path');
function walk(d, out) {
  for (const e of fs.readdirSync(d)) {
    const p = path.join(d, e);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (e.endsWith('.html')) out.push(p);
  }
}
const htmls = [];
walk('apps/manufacturer-web/src', htmls);
let n1 = 0;
for (const f of htmls) {
  let s = fs.readFileSync(f, 'utf8');
  const c = s.split('[message]="error()"').length - 1;
  if (c > 0) { s = s.split('[message]="error()"').join('[message]="error() ?? \'\'"'); fs.writeFileSync(f, s); n1 += c; }
}
console.log('error-msg patched:' + n1);
function rep(f, a, b) {
  let s = fs.readFileSync(f, 'utf8');
  const n = s.split(a).length - 1;
  if (n === 0) { console.log('MISS ' + f + ' :: ' + a.slice(0,60)); return; }
  fs.writeFileSync(f, s.split(a).join(b));
  console.log('OK ' + f + ' x' + n);
}
rep('apps/manufacturer-web/src/app/pages/job-tickets/job-ticket-detail.component.html',
  '{{ formatDateJalali(ticket()!.createdAt) }}',
  "{{ ticket()!.createdAt ? formatDateJalali(ticket()!.createdAt) : '\u2014' }}");
rep('apps/manufacturer-web/src/app/pages/production-orders/production-order-detail.component.html',
  '{{ formatDateJalali(order()!.requestedDate) }}',
  "{{ order()!.requestedDate ? formatDateJalali(order()!.requestedDate) : '\u2014' }}");
rep('apps/manufacturer-web/src/app/pages/job-tickets/job-ticket-detail.component.html',
  'returnQuantity.set(($event.target as HTMLInputElement).value)',
  'returnQuantity.set($any($event.target).value)');
rep('apps/manufacturer-web/src/app/pages/work-orders/work-order-detail.component.html',
  'assignKarigarId.set(($event.target as HTMLSelectElement).value)',
  'assignKarigarId.set($any($event.target).value)');
rep('apps/manufacturer-web/src/app/pages/job-tickets/job-ticket-detail.component.ts',
  '  protected readonly formatDateJalali = formatDateJalali;\n}',
  '  protected readonly formatDateJalali = formatDateJalali;\n  protected readonly formatNumber = formatNumber;\n  protected readonly Number = Number;\n}');
rep('apps/manufacturer-web/src/app/pages/production-orders/production-order-detail.component.ts',
  '  protected readonly formatNumber = formatNumber;\n}',
  '  protected readonly formatNumber = formatNumber;\n  protected readonly Number = Number;\n}');
