import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const dir = path.join(root, 'jewelry-platform-spec');
const norm = /\u0628\u0627\u06cc\u062f|\u0627\u0644\u0632\u0627\u0645|\u0645\u0645\u0646\u0648\u0639|\u0627\u062c\u0628\u0627\u0631\u06cc|\u063a\u06cc\u0631\u0642\u0627\u0628\u0644|must|MUST|never|NEVER|acceptance|Acceptance|invariant|Invariant|threshold/i;
for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.md'))) {
  const t = fs.readFileSync(path.join(dir, f), 'utf8');
  console.log('##### ' + f);
  let n = 0;
  for (const l of t.split(/\r?\n/)) {
    const h = /^#{2,4} /.test(l);
    if (h || (norm.test(l) && n < 40)) { console.log((h ? 'H: ' : 'N: ') + l.slice(0, 140)); if (!h) n++; }
  }
}
