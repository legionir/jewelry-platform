const fs = require('fs');
const s = fs.readFileSync(process.argv[2] || 'apps/manufacturer-web/build-manu.log','utf8').replace(/\u001b\[[0-9;]*m/g,'');
const lines = s.split(/\r?\n/);
for (const ln of lines) {
  const m = ln.match(/^Error: (\S+\.(ts|html)):(\d+):(\d+)\s*-\s*error (TS\d+|NG\d+): (.*)/);
  if (m) { console.log(m[1] + ':' + m[3] + '  ' + m[5] + ': ' + m[6].slice(0,100)); }
}
