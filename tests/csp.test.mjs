// CSP in public/_headers allows no inline script: pages must not use onclick="..." or <script> code in the HTML.
// The temporary root page index.html keeps one inline <script>, allowed by its sha256 hash in _headers.
// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const PUB = new URL('../public/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const htmlFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? htmlFiles(path.join(dir, e.name)) : e.name.endsWith('.html') ? [path.join(dir, e.name)] : []);
const inlineScripts = (html) => [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .filter(m => !/\ssrc=|type="application\/ld\+json"/.test(m[1] || '')).map(m => m[2]);
const headers = fs.readFileSync(path.join(PUB, '_headers'), 'utf8');

test('no inline handlers or inline scripts in site pages', () => {
  for (const f of htmlFiles(PUB)) {
    if (path.basename(f) === 'index.html' && path.dirname(f) === path.normalize(PUB).replace(/[\\/]$/, '')) continue;
    const html = fs.readFileSync(f, 'utf8');
    assert.deepEqual(html.match(/\son[a-z]+="[^"]*"/g) || [], [], `${f}: use data-action, not on...="..."`);
    assert.equal(inlineScripts(html).length, 0, `${f}: move <script> code into a .js file`);
  }
});

test('CSP has no inline script, and allows index.html\'s own script by hash', () => {
  for (const [, src] of headers.matchAll(/script-src ([^;]+)/g)) assert.ok(!src.includes("'unsafe-inline'"), src);
  const scripts = inlineScripts(fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'));
  for (const code of scripts) {
    const hash = "'sha256-" + crypto.createHash('sha256').update(code, 'utf8').digest('base64') + "'";
    assert.ok(headers.includes(hash), `index.html script changed: put ${hash} in script-src of /* in public/_headers`);
  }
});
