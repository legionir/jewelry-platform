import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const ri = fs.readFileSync(path.join(root,'apps/api/src/routes/index.ts'),'utf8');
console.log('--- routes/index.ts (first 3000 chars) ---');
console.log(ri.slice(0,3000));
// list presentation route files
import { execSync } from 'node:child_process';
const out = execSync('node -e "const fs=require(\'fs\'),p=require(\'path\');const r=\'apps/api/src/contexts\';let f=[];(function w(x){for(const e of fs.readdirSync(x,{withFileTypes:true})){const fp=p.join(x,e.name);if(e.isDirectory())w(fp);else if(/presentation.*\.ts$/.test(fp))f.push(fp);}})(r);console.log(f.join(\'\\n\'));"', {cwd: root}).toString();
console.log('--- presentation files ---');
console.log(out);
