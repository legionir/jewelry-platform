import fs from 'node:fs';
const s = fs.readFileSync('packages/database/src/schema.ts', 'utf8');
console.log('schema lines:' + s.split(/\r?\n/).length);
console.log(s.slice(0, 1500));
console.log('...TAIL...');
console.log(s.slice(-1200));
console.log('===== migrations/index =====');
console.log(fs.readFileSync('packages/database/src/migrations/index.ts', 'utf8').slice(0, 1500));
