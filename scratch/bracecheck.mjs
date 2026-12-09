import fs from 'node:fs';
const f = process.argv[2];
const s = fs.readFileSync(f, 'utf8');
let o = 0, c = 0;
for (const ch of s) { if (ch === '{') o++; if (ch === '}') c++; }
console.log('open=' + o + ' close=' + c + ' lines=' + s.split('\n').length);
