const ts = require('C:\\Users\\Administrator\\Desktop\\p2p\\structured-ai\\structured-temp\\main\\projects\\jewelry-platform\\files\\node_modules\\.pnpm\\typescript@5.9.3\\node_modules\\typescript\\lib\\typescript.js');
const fs = require('node:fs');
const f = process.argv[2];
const src = fs.readFileSync(f, 'utf8');
const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true);
const errs = (sf.parseDiagnostics || []).map(d => {
  const p = sf.getLineAndCharacterOfPosition(d.start);
  return 'L' + (p.line + 1) + ':' + (p.character + 1) + ' ' + ts.flattenDiagnosticMessageText(d.messageText, ' ');
});
console.log(errs.length === 0 ? 'PARSE-OK' : errs.join('\n'));
