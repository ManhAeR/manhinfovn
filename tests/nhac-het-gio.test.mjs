// The /nhac-het-gio page: reading the version file of the reminder software (public/js/nhac-het-gio.js, region "nhac-helpers"),
// its place in the site (route, short header, sitemap, project card). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import worker from '../src/index.js';
import { DEFAULT } from '../src/content.js';
import { sitemapXml } from '../src/render/sitemap.js';
import { validate } from '../src/admin/validate.js';
import { schema } from '../src/admin/schema.js';
import { env } from './fixtures/fake-env.mjs';

const js = new URL('../public/js/nhac-het-gio.js', import.meta.url);
const region = (existsSync(js) ? readFileSync(js, 'utf8') : '').match(/\/\/ #region nhac-helpers[\s\S]*?\/\/ #endregion nhac-helpers/);
const { nhacVersions } = region ? new Function(region[0] + '\nreturn { nhacVersions };')() : {};
const page = async (data = DEFAULT, path = '/nhac-het-gio/') => (await worker.fetch(new Request('https://manh.info.vn' + path), env({ content: { version: 2, data } }))).text();
const header = (html) => html.match(/<!--c:header-->([\s\S]*?)<!--\/c:header-->/)[1];

test('the version file: every version with its date and lines, highest first', () => {
  const got = nhacVersions('\ufeff1.0.9 - 27/12/2026\r\n- Tự cập nhật: có bản mới\r\n- Hai - ba\r\n\r\n1.0.10 - 28/12/2026\n- Mới\n\n\n1.0.2 - 26/12/2026\n\nchữ lạ\n');
  assert.deepEqual(got, [
    { version: '1.0.10', date: '28/12/2026', lines: ['Mới'] },
    { version: '1.0.9', date: '27/12/2026', lines: ['Tự cập nhật: có bản mới', 'Hai - ba'] },
  ]); // 1.0.2 says nothing: left out
  for (const x of ['', '404: Not Found', '<html>1.0.9 - 27/12/2026</html>', null, undefined]) assert.deepEqual(nhacVersions(x), []);
});

test('the header keeps the logo and the light/dark button only; the other pages keep their menu', async () => {
  const h = header(await page());
  assert.ok(h.includes('href="../"') && h.includes('logo-spin-wrap') && h.includes('id="theme-toggle"'));
  assert.equal([...h.matchAll(/<(a|button)\b/g)].length, 2);
  assert.ok(!/mobile-menu|nav-tools|nav-pill-item/.test(h));
  const other = header(await page(DEFAULT, '/update-qlvb/'));
  assert.ok(other.includes('id="mobile-menu-btn"') && other.includes('nav-pill-item'));
});

test('the page is built from content, in the look of the home page, and its words can be edited', async () => {
  const d = structuredClone(DEFAULT), x = d.pages['nhac-het-gio'].text;
  x.hero.title = 'Tên Mới'; x.times.items[0].title = 'Lần một'; x.daily.steps[0] = 'Bước **đầu**'; x.features.items[0].hidden = true;
  assert.deepEqual(validate(d), []);
  const html = await page(d);
  assert.ok(html.includes('Tên Mới') && html.includes('Lần một') && html.includes('Bước <b>đầu</b>'));
  assert.ok(!html.includes(DEFAULT.pages['nhac-het-gio'].text.features.items[0].title));
  assert.match(html, /<footer id="main-footer" class="fixed bottom-4/);
  assert.ok(schema().texts['nhac-het-gio'] && schema().titles.some((t) => t.page === 'nhac-het-gio' && t.name));
});

test('content saved before the page existed gets it from the default', async () => {
  const d = structuredClone(DEFAULT); delete d.pages['nhac-het-gio'];
  assert.ok((await page(d)).includes(DEFAULT.pages['nhac-het-gio'].text.hero.title));
});

test('the download works without a script, and the script may read the version file', () => {
  const html = readFileSync(new URL('../public/nhac-het-gio/index.html', import.meta.url), 'utf8');
  assert.match(html, /data-nhac-download href="https:\/\/github\.com\/ManhAeR\/cac-du-an-cua-toi\/releases\/download\/nhac-het-gio\/NhacHetGio-moi-nhat\.zip"/);
  const csp = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8').match(/\n\/\*\n\s+Content-Security-Policy:.*?connect-src ([^;]+)/)[1];
  assert.ok(csp.split(' ').includes(new URL(readFileSync(js, 'utf8').match(/https:\/\/raw[^']+/)[0]).origin));
});

test('the sitemap and the projects page lead to it', async () => {
  assert.ok(sitemapXml(DEFAULT).includes('<loc>https://manh.info.vn/nhac-het-gio/</loc>'));
  assert.ok((await page(DEFAULT, '/src/du-an')).includes('href="../nhac-het-gio/" target="_top"'));
});
