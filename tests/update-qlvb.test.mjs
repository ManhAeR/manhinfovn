// The /update-qlvb page: picking the newest package of the document software (public/js/update-qlvb.js, region "qlvb-helpers"),
// its place in the site (route, shell look, sitemap). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import worker from '../src/index.js';
import { DEFAULT } from '../src/content.js';
import { routeFor } from '../src/render/routes.js';
import { sitemapXml } from '../src/render/sitemap.js';
import { validate } from '../src/admin/validate.js';
import { env } from './fixtures/fake-env.mjs';

const js = new URL('../public/js/update-qlvb.js', import.meta.url);
const region = (existsSync(js) ? readFileSync(js, 'utf8') : '').match(/\/\/ #region qlvb-helpers[\s\S]*?\/\/ #endregion qlvb-helpers/);
const { pickQlvbRelease, qlvbHistory } = region ? new Function(region[0] + '\nreturn { pickQlvbRelease, qlvbHistory };')() : {};

const rel = (v, extra = {}, file = {}) => ({
  tag_name: `qlvb-v${v}`, published_at: '2026-12-24T05:21:11Z',
  assets: [{ name: `quan-ly-van-ban-den-${v}.zip`, size: 1900707, browser_download_url: `https://github.com/ManhAeR/qlvb/releases/download/qlvb-v${v}/quan-ly-van-ban-den-${v}.zip`, ...file }],
  ...extra,
});

test('picks the highest published version, whatever the order of the list', () => {
  const got = pickQlvbRelease([
    rel('9.0.0', { draft: true }), rel('8.0.0', { prerelease: true }),
    { tag_name: 'v2.0.0', assets: [{ name: 'ManhNT-Video-Downloader-v2.0.0.zip', browser_download_url: 'https://github.com/x.zip' }] },
    { tag_name: 'qlvb-moi-nhat', assets: [{ name: 'phien-ban.json', browser_download_url: 'https://github.com/x.json' }] },
    rel('1.0.9'), rel('1.0.10'), rel('1.0.2'),
  ]);
  assert.equal(got.version, '1.0.10'); // by number, not by text
  assert.match(got.url, /quan-ly-van-ban-den-1\.0\.10\.zip$/);
  assert.equal(got.size, 1900707);
  assert.equal(got.date, '2026-12-24T05:21:11Z');
});

test('no usable release: null (the button keeps its own link)', () => {
  assert.equal(pickQlvbRelease([]), null);
  assert.equal(pickQlvbRelease({ message: 'API rate limit exceeded' }), null);
  assert.equal(pickQlvbRelease([null, {}, rel('1.0.0', {}, { browser_download_url: 'https://evil.example/x.zip' })]), null);
});

test('the history: what changed in every published version, newest first', () => {
  const got = qlvbHistory([
    rel('1.0.9', { body: '- Một\r\n* **Hai** `x`\r\n\r\nBa - bốn' }), rel('1.0.10', { body: '- Mới' }),
    rel('3.0.0', { draft: true, body: '- Nháp' }), rel('2.0.0', { prerelease: true, body: '- Thử' }), rel('1.0.2', { body: null }), rel('1.0.1', { body: '- Gói đã gỡ', assets: [] }),
    { tag_name: 'v2.0.0', body: '- Dự án khác' }, { tag_name: 'qlvb-moi-nhat', body: 'Phần mềm tự đọc' }, null,
  ]);
  assert.deepEqual(got.map((x) => x.version), ['1.0.10', '1.0.9', '1.0.1']);
  assert.deepEqual(got[1].lines, ['Một', 'Hai x', 'Ba - bốn']);
  assert.equal(got[1].date, '2026-12-24T05:21:11Z');
  assert.deepEqual(qlvbHistory(['1.0.1', '1.0.2', '1.0.3', '1.0.4', '1.0.5', '1.0.6', '1.0.7'].map((v) => rel(v, { body: v === '1.0.6' ? '' : '- x' }))).map((x) => x.version),
    ['1.0.7', '1.0.5', '1.0.4', '1.0.3', '1.0.2'], 'the last five that say something');
  assert.deepEqual(qlvbHistory([rel('1.0.7', { body: '- x' }), rel('1.0.6', { body: '- x' })], ['1.0.6']).map((x) => x.version), ['1.0.7'], 'a version written in /admin is not taken from GitHub');
  assert.deepEqual(qlvbHistory({ message: 'API rate limit exceeded' }), []);
});

test('the page asks the repo of the document software, where version 2.8.0 and later are released', () => {
  assert.ok(readFileSync(js, 'utf8').includes("'https://api.github.com/repos/ManhAeR/qlvb/releases?per_page=100'"));
  const html = readFileSync(new URL('../public/update-qlvb/index.html', import.meta.url), 'utf8');
  assert.deepEqual([...html.matchAll(/data-qlvb-download href="([^"]+)"/g)].map((m) => m[1]), Array(2).fill('https://github.com/ManhAeR/qlvb/releases'));
  assert.ok(!html.includes('cac-du-an-cua-toi'));
  // the package that makes Windows trust the program: of one version, so that its SHA-256 on the page stays true, right under the button of the program
  assert.match(html, /data-qlvb-download[\s\S]{0,700}?<\/a>\s*<a href="https:\/\/github\.com\/ManhAeR\/qlvb\/releases\/download\/qlvb-v2\.8\.1\/cai-tin-cay-may-moi\.zip"/);
});

test('/update-qlvb/ is rebuilt from content and looks like the home shell', async () => {
  assert.equal(routeFor('/update-qlvb/', 200).file, 'update-qlvb/index.html');
  const d = structuredClone(DEFAULT); d.site.header.brand = 'Tên Mới';
  const html = await (await worker.fetch(new Request('https://manh.info.vn/update-qlvb/'), env({ content: { version: 2, data: d } }))).text();
  assert.ok(html.includes('Tên Mới'));
  assert.ok(html.includes('href="../#gioi-thieu"') && !html.includes('href="#gioi-thieu"'), 'the menu leads back to the home page');
  assert.ok(html.includes('logo-spin-wrap'), 'the logo of the home page');
  assert.match(html, /<footer id="main-footer" class="fixed bottom-4/, 'the floating footer of the home page');
});

test('the history written in /admin: newest first, five at most, a hidden version is only named', async () => {
  const d = structuredClone(DEFAULT), h = d.pages['update-qlvb'].text.history;
  h.title = 'Có gì mới'; h.button = 'Xem có gì mới';
  h.items = ['1.0.9', '1.0.10', '1.0.2', '1.0.3', '1.0.4', '1.0.5', '1.0.6'].map((v) => ({ version: v, date: v === '1.0.9' ? '' : '24/12/2026', lines: [`**Mới** ở <${v}>`] }));
  h.items[1].hidden = true;
  assert.deepEqual(validate(d), []);
  const html = await (await worker.fetch(new Request('https://manh.info.vn/update-qlvb/'), env({ content: { version: 2, data: d } }))).text();
  const box = html.match(/<!--c:history\.items-->([\s\S]*?)<!--\/c:history\.items-->/)[1], rows = box.split('<template')[0];
  assert.deepEqual([...rows.matchAll(/<div class="faq-item[^>]*data-version="([^"]+)"/g)].map((m) => m[1]), ['1.0.9', '1.0.6', '1.0.5', '1.0.4', '1.0.3']);
  assert.ok(rows.includes('<div hidden data-version="1.0.10"></div>') && !rows.includes('&lt;1.0.10&gt;'));
  assert.deepEqual([...rows.matchAll(/aria-expanded="(\w+)"/g)].map((m) => m[1]), ['true', 'false', 'false', 'false', 'false']);
  assert.ok(rows.includes('<span>Phiên bản 1.0.9</span>') && rows.includes('<span>Phiên bản 1.0.6 (24/12/2026)</span>'));
  assert.ok(rows.includes('<li><b>Mới</b> ở &lt;1.0.9&gt;</li>'));
  assert.ok(box.includes('<template id="version-history-row">'), 'the row js/lich-su-ban.js fills for a version that is only on GitHub');
  assert.ok(html.includes('Có gì mới') && html.includes('Xem có gì mới'));
});

test('a version in /admin is three numbers, once', () => {
  const wrong = (f) => { const d = structuredClone(DEFAULT); f(d.pages['update-qlvb'].text.history.items); return validate(d).map((x) => x.path); };
  for (const v of ['', 'v1.0.6', '1.0', '1.0.6 ']) assert.deepEqual(wrong((x) => { x[0].version = v; }), ['pages.update-qlvb.text.history.items.0.version'], v);
  assert.deepEqual(wrong((x) => { x[1].version = x[0].version; }), ['pages.update-qlvb.text.history.items.1.version']);
});

test('the sitemap lists /update-qlvb/', () => {
  assert.ok(sitemapXml(DEFAULT).includes('<loc>https://manh.info.vn/update-qlvb/</loc>'));
});
