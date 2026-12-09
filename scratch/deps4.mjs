import fs from 'node:fs';
console.log('--- memberships ports (sms) ---');
const mp = fs.readFileSync('apps/api/src/contexts/memberships/application/ports.ts', 'utf8');
console.log(mp.slice(0, 1600));
console.log('--- gold Deps ---');
const { execSync } = await import('node:child_process');
console.log(execSync('grep -rn "export interface.*Deps" apps/api/src/contexts/gold-ledger/application/*.ts | grep -v test', { cwd: '.' }).toString().slice(0, 2000));
console.log('--- env.ts ---');
console.log(fs.readFileSync('apps/api/src/env.ts', 'utf8').slice(0, 1800));
