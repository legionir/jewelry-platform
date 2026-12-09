import fs from 'node:fs';
const P = 'apps/api/src/contexts/catalog/domain/public-listing.ts';
const lines = fs.readFileSync(P, 'utf8').split(/\r?\n/);
const i = lines.findIndex(l => l.includes('LISTING_NOT_FOUND'));
if (i < 0) throw new Error('line missing');
lines[i] = "    super('LISTING_NOT_FOUND', '" + '\u0622\u06af\u0647\u06cc \u06cc\u0627\u0641\u062a \u0646\u0634\u062f: \u200e' + "' + id, 404);";
fs.writeFileSync(P, lines.join('\n'));
console.log('line fixed');
