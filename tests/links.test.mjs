// Every internal link / asset on the site's pages points at a file that exists in public/ (no server needed).
// Addresses resolve the way Cloudflare serves the assets: /trang-dang-hoan-thien → trang-dang-hoan-thien.html, /tools/pdf-pro/ → tools/pdf-pro/index.html.
// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homePages } from '../src/render/page.js';
import { DEFAULT } from '../src/content.js';
import { sitemapXml } from '../src/render/sitemap.js';

const pub = fileURLToPath(new URL('../public/', import.meta.url));
const SITE = 'https://manh.info.vn';

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? htmlFiles(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []);
}
// served path → the file Cloudflare answers with, or null
function fileFor(path) {
  const p = decodeURIComponent(path).replace(/^\//, '');
  const tries = p === '' || p.endsWith('/') ? [p + 'index.html'] : [p, p + '.html', p + '/index.html'];
  return tries.map(t => join(pub, t)).find(f => existsSync(f) && statSync(f).isFile()) || null;
}
const pageUrl = (file) => new URL(relative(pub, file).split(sep).join('/'), SITE + '/');

test('internal links and assets in every page resolve to a file', () => {
  const broken = [];
  for (const file of htmlFiles(pub)) {
    const html = readFileSync(file, 'utf8');
    const refs = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g), ...html.matchAll(/location\.replace\('([^']+)'/g),
      ...html.matchAll(/<meta property="og:(?:url|image)" content="([^"]+)"/g)].map(m => m[1]);
    for (const ref of new Set(refs)) {
      if (/^(mailto:|tel:|data:|javascript:|#|blob:)/.test(ref) || ref.includes('${')) continue;
      const u = new URL(ref, pageUrl(file));
      if (u.origin !== SITE) continue;
      if (!fileFor(u.pathname)) broken.push(`${relative(pub, file)}: ${ref}`);
    }
  }
  assert.deepEqual(broken, []);
});

test('every #section of the home frame loads an existing page', () => {
  const targets = Object.entries(homePages(DEFAULT)).map(([key, path]) => [null, key, path]);
  assert.ok(targets.length >= 10);
  for (const [, key, path] of targets) assert.ok(fileFor('/' + path), `#${key} → ${path} is missing`);
});

test('the sitemap lists only addresses that exist', () => {
  const xml = sitemapXml(DEFAULT); // served by the Worker (src/render/sitemap.js)
  for (const [, loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) assert.ok(fileFor(new URL(loc).pathname), loc);
});
