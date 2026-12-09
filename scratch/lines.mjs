import fs from 'node:fs';
const [f, a, b] = process.argv.slice(2);
const lines = fs.readFileSync(f, 'utf8').split('\n');
for (let i = Number(a) - 1; i < Math.min(lines.length, Number(b)); i++) console.log((i + 1) + ': ' + lines[i]);
