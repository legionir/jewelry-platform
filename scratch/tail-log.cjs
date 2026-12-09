const fs = require('fs');
const f = process.argv[2];
const s = fs.readFileSync(f,'utf8').replace(/\u001b\[[0-9;]*m/g,'');
const errs = [...s.matchAll(/ERROR\] ([^\r\n]{0,180})/g)];
console.log('n:' + errs.length);
for (const e of errs.slice(0,10)) console.log(e[1]);
console.log('TAIL:' + JSON.stringify(s.slice(-400)));
