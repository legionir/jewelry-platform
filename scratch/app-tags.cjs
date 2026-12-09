const fs = require('fs');
const path = require('path');
function walk(d, out) {
  for (const e of fs.readdirSync(d)) {
    const p = path.join(d, e);
    if (e === 'node_modules') continue;
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (e.endsWith('.html')) out.push(p);
  }
}
for (const a of ['consumer-web','keifi-web','platform-admin-web']) {
  const hs = []; walk('apps/' + a + '/src', hs);
  const tags = new Set();
  for (const f of hs) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/<(app-[a-z-]+)/g)) tags.add(m[1]);
  }
  console.log(a + ': ' + [...tags].join(', '));
}
for (const f of ['packages/design-system-angular/src/primitives/surface/surface.component.ts','packages/design-system-angular/src/primitives/stack/stack.component.ts','packages/design-system-angular/src/primitives/text/text.component.ts','packages/design-system-angular/src/primitives/button/button.component.ts','packages/design-system-angular/src/feedback/alert/alert.component.ts']) {
  const s = fs.readFileSync(f, 'utf8');
  console.log(f.split('/').slice(-2).join('/') + ' -> ' + (s.match(/selector:\s*'([^']+)'/)||[])[1]);
}
