const fs = require('fs');
const path = require('path');
function walk(d, out) {
  for (const e of fs.readdirSync(d)) {
    if (e === 'node_modules' || e === 'dist') continue;
    const p = path.join(d, e);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (e.endsWith('.ts')) out.push(p);
  }
}
const files = []; walk('apps', files);
const users = new Set(); let tsext = 0; const tsextFiles = [];
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  if (s.includes('platform-browser/animations')) users.add(f.split(path.sep)[1]);
  const m = s.match(/from\s*['"][^'"]*\.ts['"]/);
  if (m && !f.includes('.spec.')) { tsext++; if (tsextFiles.length < 5) tsextFiles.push(f + ' :: ' + m[0].slice(0,60)); }
}
console.log('anim: ' + [...users].join(','));
console.log('tsext-imports: ' + tsext);
console.log(tsextFiles.join('\n'));
