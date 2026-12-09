import fs from 'node:fs';
console.log('===== 014 pricing cols =====');
const p = fs.readFileSync('packages/database/src/migrations/014_pricing.ts', 'utf8');
console.log(p.slice(0, 2600));
console.log('===== rls.ts =====');
console.log(fs.readFileSync('packages/database/src/migrations/rls.ts', 'utf8').slice(0, 2000));
