const fs = require('fs');
const s = fs.readFileSync('apps/manufacturer-web/build-manu.log','utf8').replace(/\u001b\[[0-9;]*m/g,'');
const lines = s.split(/\r?\n/);
let cur = '';
for (const ln of lines) {
  const f = ln.match(/^(Warning|Error): (\S+\.ts):(\d+):(\d+)/);
  if (f) { cur = f[2] + ':' + f[3]; continue; }
  const e = ln.match(/(error|warning) (TS\d+|NG\d+): (.*)/);
  if (e) { console.log(cur + '  ' + e[2] + ': ' + e[3].slice(0,110)); cur=''; }
}
