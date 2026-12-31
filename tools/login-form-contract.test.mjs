import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const APPS = ['consumer-web', 'keifi-web', 'manufacturer-web', 'platform-admin-web', 'retailer-web', 'wholesaler-web'];

test('login forms place jip-input and the submit button directly in <form> in all six apps (Stitch v2 space-y-5 gap, no jip-stack wrapper)', () => {
  for (const app of APPS) {
    const src = readFileSync(new URL(`../apps/${app}/src/app/pages/login/login.component.ts`, import.meta.url), 'utf8');
    assert.ok(!src.includes('jip-stack'), `${app}: login form controls must not be wrapped in jip-stack`);
    assert.ok(!src.includes('StackComponent'), `${app}: StackComponent must not be imported by the login page`);
    assert.ok(src.includes('dir="rtl"'), `${app}: login shell keeps RTL direction`);
    const forms = [...src.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].map((m) => m[1]);
    assert.equal(forms.length, 2, `${app}: phone step and OTP step each render one <form>`);
    for (const body of forms) {
      // The field and its action are direct children of <form>, so the card's 20px grid gap (space-y-5) applies between them.
      assert.match(body, /<jip-input\b/, `${app}: each login form contains its jip-input field`);
      assert.match(body, /<jip-button[^>]*type="submit"/, `${app}: each login form contains its submit button`);
    }
  }
});
