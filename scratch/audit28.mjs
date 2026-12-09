import fs from 'node:fs';
const s = fs.readFileSync('packages/database/src/schema.ts', 'utf8');
console.log('schema total lines: ' + s.split(/\r?\n/).length);
const db = s.indexOf('export interface Database');
console.log(s.slice(db, db + 2500));
console.log('===== commerce.ts tables =====');
const c = fs.readFileSync('packages/database/src/tables/commerce.ts', 'utf8');
console.log('lines:' + c.split(/\r?\n/).length);
console.log(c.slice(0, 1200));
