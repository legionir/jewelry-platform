import fs from 'node:fs';
const P = 'apps/api/src/routes/index.ts';
const NL = String.fromCharCode(10);
let w = fs.readFileSync(P, 'utf8');
if (w.includes('InMemoryRolePermissionRepository')) throw new Error('already wired');
w = w.replace('    approvals: new InMemoryApprovalRepository(),',
  '    approvals: new InMemoryApprovalRepository(),' + NL + '    rolePermissions: new InMemoryRolePermissionRepository(),');
w = w.replace("} from '../contexts/authorization/presentation/authorization.routes.js';",
  "} from '../contexts/authorization/presentation/authorization.routes.js';" + NL +
  "import { InMemoryRolePermissionRepository } from '../contexts/authorization/infrastructure/role-permission.repository.js';");
fs.writeFileSync(P, w);
console.log('wired');
