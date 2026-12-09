import fs from 'node:fs';
console.log('tables/: ' + fs.readdirSync('packages/database/src/tables').join(','));
const s = fs.readFileSync('packages/database/src/schema.ts', 'utf8');
console.log('schema imports head:');
console.log(s.slice(0, 2500));
