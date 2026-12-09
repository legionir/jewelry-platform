const fs = require('fs');
const path = require('path');
const root = 'packages/design-system-angular/src';
const files = [];
for (const d of fs.readdirSync(root)) {
  const dp = path.join(root, d);
  if (!fs.statSync(dp).isDirectory()) continue;
  for (const e of fs.readdirSync(dp)) {
    const p = path.join(dp, e, e + '.component.ts');
    if (fs.existsSync(p)) files.push(p);
  }
}
console.log('total:' + files.length);
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  const m = s.match(/import\s*\{([^}]*)\}\s*from\s*'@angular\/core'/);
  const hasInput = m ? /\binput\b/.test(m[1]) : false;
  const hasDir = /\bdir\s*=\s*input/.test(s);
  console.log((hasInput ? 'IN ' : 'NOIN ') + (hasDir ? 'DIR ' : 'NODIR ') + f);
}
const sel = fs.readFileSync(root + '/inputs/select/select.component.ts', 'utf8');
console.log('select-readonly:' + /readonly\s+readonly\s*=/.test(sel));
