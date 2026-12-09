import fs from 'node:fs';
const t = fs.readFileSync('apps/api/src/contexts/catalog/presentation/catalog.routes.ts', 'utf8');
console.log('LINES: ' + t.split(/\r?\n/).length);
const fns = [...t.matchAll(/function (\w+)/g)].map(m => m[1]);
console.log('fns: ' + fns.join(','));
console.log(t.slice(-900));
