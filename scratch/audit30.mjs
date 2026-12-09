import fs from 'node:fs';
console.log('tables/index: ' + fs.readFileSync('packages/database/src/tables/index.ts', 'utf8').slice(0, 600));
const s = fs.readFileSync('packages/database/src/schema.ts', 'utf8');
const db = s.indexOf('export interface Database');
console.log(s.slice(db, db + 900));
console.log('UsersTable defined: ' + (/interface UsersTable/.test(s) ? 'in schema.ts' : 'elsewhere'));
