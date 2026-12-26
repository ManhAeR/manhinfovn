// CSP in public/_headers allows no inline script: pages must not use onclick="..." or <script> code in the HTML.
// The former temporary page trang-dang-hoan-thien.html keeps one inline <script>, allowed by its sha256 hash in _headers.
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
  .filter(m => !/\ssrc=|type="application\/(ld\+)?json"/.test(m[1] || '')).map(m => m[2]);
const headers = fs.readFileSync(path.join(PUB, '_headers'), 'utf8');

test('no inline handlers or inline scripts in site pages', () => {
  for (const f of htmlFiles(PUB)) {
    if (path.basename(f) === 'trang-dang-hoan-thien.html' && path.dirname(f) === path.normalize(PUB).replace(/[\\/]$/, '')) continue;
    const html = fs.readFileSync(f, 'utf8');
    assert.deepEqual(html.match(/\son[a-z]+="[^"]*"/g) || [], [], `${f}: use data-action, not on...="..."`);
    assert.equal(inlineScripts(html).length, 0, `${f}: move <script> code into a .js file`);
  }
});

test('CSP has no inline script, and allows trang-dang-hoan-thien.html\'s own script by hash', () => {
  for (const [, src] of headers.matchAll(/script-src ([^;]+)/g)) assert.ok(!src.includes("'unsafe-inline'"), src);
  const scripts = inlineScripts(fs.readFileSync(path.join(PUB, 'trang-dang-hoan-thien.html'), 'utf8'));
  for (const code of scripts) {
    const hash = "'sha256-" + crypto.createHash('sha256').update(code, 'utf8').digest('base64') + "'";
    assert.ok(headers.includes(hash), `trang-dang-hoan-thien.html script changed: put ${hash} in script-src of /* in public/_headers`);
  }
});

// _headers: path → its header lines, in file order. Cloudflare applies every rule that matches: a second value of the same
// header is joined to the first with a comma, unless a "! Name" line drops the earlier one first.
const rules = [...headers.replace(/^#.*$/gm, '').split(/\n(?=\/)/)].map(b => b.trim()).filter(b => b.startsWith('/'))
  .map(b => { const [path, ...lines] = b.split('\n').map(l => l.trim()).filter(Boolean); return { path, lines }; });
const finalHeader = (path, name) => { // value a request for this exact rule path ends up with
  let v = null;
  for (const r of rules) {
    const hit = r.path === path || r.path === '/*' || (r.path.endsWith('/*') && path.startsWith(r.path.slice(0, -1)));
    if (!hit) continue;
    for (const l of r.lines) { if (l === '! ' + name) v = null; else if (l.startsWith(name + ':')) { const x = l.slice(name.length + 1).trim(); v = v ? v + ', ' + x : x; } }
  }
  return v;
};

test('camera is allowed only where a page needs it (PDF Pro, data tool; the home page: tests/worker-pages.test.mjs)', () => {
  for (const p of ['/tools/pdf-pro/', '/tools/tien-ich-tra-cuu-vbhc/']) assert.equal((finalHeader(p, 'Permissions-Policy') || '').match(/camera=\([^)]*\)/g)?.join(' '), 'camera=(self)', p);
  for (const p of ['/trang-dang-hoan-thien', '/src/trang-chu.html', '/tools/studio-xu-ly-anh-pro/', '/tools/ho-tro-tai/']) assert.equal((finalHeader(p, 'Permissions-Policy') || '').match(/camera=\([^)]*\)/g)?.join(' '), 'camera=()', p);
  for (const p of ['/', '/tools/pdf-pro/', '/tools/studio-xu-ly-anh-pro/', '/tools/tien-ich-tra-cuu-vbhc/', '/tools/doc-van-ban/']) assert.equal((finalHeader(p, 'Content-Security-Policy') || '').match(/default-src/g)?.length, 1, `${p}: exactly one CSP`);
});

test('every script loaded from the CDN has an SRI hash in js/main.js', () => {
  const main = fs.readFileSync(path.join(PUB, 'js/main.js'), 'utf8');
  const urls = fs.readdirSync(path.join(PUB, 'js')).filter(f => f.endsWith('.js')).flatMap(f =>
    [...fs.readFileSync(path.join(PUB, 'js', f), 'utf8').matchAll(/loadScriptOnce\((?:CDN \+ )?'([^']+)'/g)].map(m => (m[1].startsWith('http') ? m[1] : 'https://cdn.jsdelivr.net/npm/' + m[1])));
  assert.ok(urls.length >= 6);
  for (const u of new Set(urls)) assert.match(main, new RegExp(`'${u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}': 'sha384-`), u);
});
