import fs from 'node:fs';
const p = fs.readFileSync('packages/database/src/tables/platform.ts', 'utf8');
console.log('platform tables: ' + [...p.matchAll(/export interface (\w+)/g)].map(m => m[1]).join(', '));
const s = fs.readFileSync('packages/database/src/schema.ts', 'utf8');
const i = s.indexOf('export interface SessionsTable');
console.log(s.slice(i, i + 700));
console.log('TENANT list head at: ' + s.indexOf('TENANT_SCOPED_TABLES'));
