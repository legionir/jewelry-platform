import { execSync } from 'node:child_process';
function sh(c) { try { return execSync(c).toString().slice(0, 1200); } catch (e) { return 'NONE'; } }
console.log(sh('grep -rl "codeHash" apps/api/src/contexts/identity/infrastructure'));
console.log(sh('grep -rn "randomUUID\|randomBytes" apps/api/src/contexts/identity/infrastructure/sms-provider.ts apps/api/src/contexts/identity/application/verify-otp.ts | head -6'));
console.log(sh('grep -rn "hash" apps/api/src/contexts/identity/application/verify-otp.ts | head -8'));
