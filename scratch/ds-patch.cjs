const fs = require('fs');
const path = require('path');
const root = 'packages/design-system-angular/src';
let patched = [];
for (const d of fs.readdirSync(root)) {
  const dp = path.join(root, d);
  if (!fs.statSync(dp).isDirectory()) continue;
  for (const e of fs.readdirSync(dp)) {
    const base = path.join(dp, e, e + '.component');
    const tsf = base + '.ts', htmlf = base + '.html';
    if (!fs.existsSync(tsf) || !fs.existsSync(htmlf)) continue;
    const html = fs.readFileSync(htmlf, 'utf8');
    if (!html.includes('dir()')) continue;
    let ts = fs.readFileSync(tsf, 'utf8');
    if (/\bdir\s*=\s*input/.test(ts)) continue;
    const m = ts.match(/export class (\w+) \{/);
    if (!m) { console.log('NOCLASS ' + tsf); continue; }
    ts = ts.replace(m[0], m[0] + "\n  readonly dir = input<'ltr' | 'rtl'>('rtl');");
    fs.writeFileSync(tsf, ts);
    patched.push(e);
  }
}
console.log('patched:' + patched.length + ' ' + patched.join(','));
function rep(f, a, b) {
  let s = fs.readFileSync(f, 'utf8');
  const n = s.split(a).length - 1;
  s = s.split(a).join(b);
  fs.writeFileSync(f, s);
  console.log(f + ' replaced:' + n);
}
rep(root + '/inputs/input/input.component.html', 'showPasswordToggle()', 'showPassword()');
rep(root + '/inputs/select/select.component.html', '[readonly]="readonly()"', '[attr.readonly]="readonly() || null"');
rep(root + '/navigation/tabs/tabs.component.html', '<tablist class=', '<div class=');
rep(root + '/navigation/tabs/tabs.component.html', '</tablist>', '</div>');
