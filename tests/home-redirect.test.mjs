// The code redirects of public/js/main.js (region "home-redirect"): an old #code of /home goes to the new one. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const region = src.match(/\/\/ #region home-redirect[\s\S]*?\/\/ #endregion home-redirect/);
assert.ok(region, 'home-redirect region not found in main.js');
const { redirectedHash } = new Function(region[0] + '\nreturn { redirectedHash };')();

test('a project code on its page, then a whole code with what follows it', () => {
  assert.equal(redirectedHash('du-an/cu', { 'du-an/cu': 'du-an/moi' }), 'du-an/moi');
  assert.equal(redirectedHash('pdf-cu/x', { 'pdf-cu': 'pdf-pro' }), 'pdf-pro/x');
  assert.equal(redirectedHash('pdf-cu', { 'pdf-cu': 'pdf-pro' }), 'pdf-pro');
});

test('no match, no map, or an inherited name: nothing', () => {
  assert.equal(redirectedHash('du-an/studio', { 'du-an/cu': 'du-an/moi' }), null);
  assert.equal(redirectedHash('du-an', undefined), null);
  assert.equal(redirectedHash('constructor', {}), null);
  assert.equal(redirectedHash('', { '': 'x' }), null);
});
