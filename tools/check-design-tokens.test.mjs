import test from 'node:test';
import assert from 'node:assert/strict';
import { findColorViolations } from './check-design-tokens.mjs';

test('rejects raw hex and rgb/hsl colors in component styles', () => {
  const violations = findColorViolations('a { color: #fff; background: rgba(0,0,0,.5); border-color: hsl(20 10% 10%); }');
  assert.deepEqual(violations.map((v) => v.value), ['#fff', 'rgba(', 'hsl(']);
});

test('accepts semantic CSS custom properties and token definitions with var()', () => {
  assert.deepEqual(findColorViolations('.card { color: var(--color-on-surface); border: 1px solid var(--color-border); }'), []);
});

test('exempts only the meta theme-color declaration in index.html', () => {
  assert.deepEqual(findColorViolations('<meta name="theme-color" content="#b8860b">'), []);
  assert.equal(findColorViolations('<div style="color:#b8860b"></div>').length, 1);
});
