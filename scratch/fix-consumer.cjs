const fs = require('fs');
const path = require('path');
const tags = ['surface','stack','text','button','alert'];
function walk(d, out) {
  for (const e of fs.readdirSync(d)) {
    const p = path.join(d, e);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (e.endsWith('.html')) out.push(p);
  }
}
const hs = []; walk('apps/consumer-web/src', hs);
let n = 0;
for (const f of hs) {
  let s = fs.readFileSync(f, 'utf8');
  for (const t of tags) {
    s = s.split('<app-' + t).join('<jip-' + t);
    s = s.split('</app-' + t + '>').join('</jip-' + t + '>');
  }
  fs.writeFileSync(f, s); n++;
}
console.log('files:' + n);
