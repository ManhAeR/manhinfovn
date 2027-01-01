// The Worker rebuilds every page from content (KV "content", else content/default.json) and serves /sitemap.xml.
// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { DEFAULT } from '../src/content.js';
import { sitemapXml } from '../src/render/sitemap.js';
import { env, SHOWN } from './fixtures/fake-env.mjs';

test('pages are rebuilt from KV content', async () => {
  const d = structuredClone(DEFAULT); d.site.header.brand = 'Tên Mới';
  const res = await worker.fetch(new Request('https://manh.info.vn/'), env({ content: { version: 2, data: d } }));
  assert.equal(res.status, 200);
  assert.ok((await res.text()).includes('Tên Mới'));
  assert.equal(res.headers.get('etag'), null);
  assert.equal(res.headers.get('content-length'), null);
  assert.equal(res.headers.get('x-test-asset'), '1'); // the other headers of the asset answer are kept
  assert.equal(res.headers.get('permissions-policy'), 'camera=(self), microphone=(), geolocation=(), payment=()'); // for the tools in its frame
  // a section page asked for by its .html name is rebuilt too
  const d2 = structuredClone(DEFAULT); d2.pages['du-an'].blocks[0].title = 'Dự án mới';
  const r2 = await worker.fetch(new Request('https://manh.info.vn/src/du-an.html'), env({ content: { version: 2, data: d2 } }));
  assert.ok((await r2.text()).includes('Dự án mới'));
});

test('non-html, redirects, 304 and HEAD pass through untouched', async () => {
  for (const [path, init] of [['/js/main.js', {}], ['/tools/pdf-pro', {}], ['/', { method: 'HEAD' }]]) {
    const e = env(), res = await worker.fetch(new Request('https://manh.info.vn' + path, init), e);
    assert.equal(res, e.last, path); // the very answer of ASSETS, not rebuilt
  }
  // If-None-Match is dropped before asking ASSETS: a page built from KV must not get the asset's 304
  const res = await worker.fetch(new Request('https://manh.info.vn/', { headers: { 'If-None-Match': '"x"' } }), env());
  assert.equal(res.status, 200);
});

test('while KV cannot be read, no page shows a bank account', async () => {
  for (const path of ['/', '/tools/pdf-pro/', '/tools/studio-xu-ly-anh-pro/', '/src/huong-dan-su-dung', '/update-qlvb/', '/khong-co']) {
    const html = await (await worker.fetch(new Request('https://manh.info.vn' + path), env({}, { CONTENT: { get: async () => { throw new Error('kv down'); } } }))).text();
    assert.ok(!html.includes(DEFAULT.site.coffee.account), path);
    assert.ok(!html.includes('img.vietqr.io'), path);
    assert.ok(html.includes('"coffee":null'), path); // rebuilt, not the static page
  }
});

test('the cup shown as chosen is the one the QR is for', async () => {
  const d = structuredClone(DEFAULT); d.site.coffee.cups = [2, 1, 5];
  const html = await (await worker.fetch(new Request('https://manh.info.vn/tools/pdf-pro/'), env({ content: { version: 2, data: d } }))).text();
  assert.deepEqual([...html.matchAll(/data-cups="(\d+)" aria-pressed="true"/g)].map((m) => m[1]), ['1']);
});

test('unknown path gets the rebuilt 404 page with status 404', async () => {
  const d = structuredClone(DEFAULT); d.site.notFound.title = 'Lạc rồi';
  const res = await worker.fetch(new Request('https://manh.info.vn/khong-co'), env({ content: { version: 2, data: d } }));
  assert.equal(res.status, 404);
  assert.ok((await res.text()).includes('Lạc rồi'));
});

test('sitemap lists home, visible in-site tools and the guide', async () => {
  const xml = sitemapXml(SHOWN);
  assert.deepEqual([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]), [
    'https://manh.info.vn/', 'https://manh.info.vn/tools/studio-xu-ly-anh-pro/',
    'https://manh.info.vn/tools/pdf-pro/', 'https://manh.info.vn/tools/tien-ich-tra-cuu-vbhc/', 'https://manh.info.vn/tools/ho-tro-tai/', 'https://manh.info.vn/tools/doc-van-ban/', 'https://manh.info.vn/tools/tao-ma-qr/', 'https://manh.info.vn/src/huong-dan-su-dung', 'https://manh.info.vn/update-qlvb/', 'https://manh.info.vn/nhac-het-gio/', 'https://manh.info.vn/quyen-rieng-tu/']);
  assert.ok(xml.includes('<lastmod>2026-12-22</lastmod>'));
  const d = structuredClone(SHOWN);
  d.site.tools[3].hidden = true; d.site.tools[1].href = 'https://example.com/x'; d.site.tools[2].updatedAt = 'hôm qua';
  const x2 = sitemapXml(d);
  assert.ok(!x2.includes('ho-tro-tai') && !x2.includes('example.com') && !x2.includes('hôm qua'));
  const d3 = structuredClone(SHOWN); d3.site.tools.push({ ...d3.site.tools[1], key: 'pdf-2' });
  assert.equal(sitemapXml(d3).split('/tools/pdf-pro/<').length, 2, 'two tools on one page: one <url>');
  const res = await worker.fetch(new Request('https://manh.info.vn/sitemap.xml'), env());
  assert.equal(res.headers.get('content-type'), 'application/xml; charset=utf-8');
  assert.equal(await res.text(), sitemapXml(DEFAULT));
});

test('contact form and old addresses work as before', async () => {
  const e = env();
  for (const [path, to] of [['/studio-xu-ly-anh-pro', '/tools/studio-xu-ly-anh-pro/'], ['/huong-dan-su-dung.html', '/src/huong-dan-su-dung'],
    ['/home', '/'], ['/home/', '/'], ['/home.html', '/']]) {
    const res = await worker.fetch(new Request('https://manh.info.vn' + path), e);
    assert.equal(res.status, 301);
    assert.equal(new URL(res.headers.get('location')).pathname, to);
  }
  assert.equal((await worker.fetch(new Request('https://manh.info.vn/home?a=1'), e)).headers.get('location'), 'https://manh.info.vn/?a=1');
  const res = await worker.fetch(new Request('https://manh.info.vn/api/contact', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}' }), e);
  assert.equal(res.status, 403);
});

test('the former temporary page is served as is', async () => {
  const e = env(), res = await worker.fetch(new Request('https://manh.info.vn/trang-dang-hoan-thien'), e);
  assert.equal(res.status, 200);
  assert.equal(res, e.last);
});

test('content that breaks a template falls back to the static page, never an error', async () => {
  const d = structuredClone(DEFAULT); delete d.site.footer; d.site.header.nav.push(null);
  const logged = [], err = console.error; console.error = (...a) => logged.push(a.join(' '));
  try {
    const res = await worker.fetch(new Request('https://manh.info.vn/'), env({ content: { version: 2, data: d } }));
    assert.equal(res.status, 200);
    assert.ok((await res.text()).includes('id="main-footer"')); // the static page, footer included
    assert.equal(res.headers.get('etag'), null);
    assert.ok(logged.some((l) => l.includes('render')));
  } finally { console.error = err; }
});

test('the sitemap date of a tool or a software page is the last change of its card or its own words', () => {
  const d = structuredClone(DEFAULT);
  d.pages['pdf-pro'].updatedAt = '2030-01-02'; d.pages['update-qlvb'].updatedAt = '2030-01-03'; d.pages.studio.updatedAt = '2001-01-01';
  const xml = sitemapXml(d);
  const date = (p) => xml.match(new RegExp(p + '</loc><lastmod>([^<]*)'))?.[1];
  assert.equal(date('/tools/pdf-pro/'), '2030-01-02');
  assert.equal(date('/update-qlvb/'), '2030-01-03');
  assert.equal(date('/tools/studio-xu-ly-anh-pro/'), DEFAULT.site.tools[0].updatedAt);
});

test('the Studio guide leaves the sitemap with the Studio', () => {
  const d = structuredClone(DEFAULT);
  d.site.tools.find((t) => t.key === 'studio').hidden = true;
  assert.ok(!sitemapXml(d).includes('huong-dan-su-dung'));
});

test('the video page is closed (404) while its tool is hidden or gone, and opens again when it is shown', async () => {
  const get = (data, path, method = 'GET') => worker.fetch(new Request('https://manh.info.vn' + path, { method }), env({ content: { version: 2, data } }));
  const off = structuredClone(SHOWN); off.site.tools.find((t) => t.key === 'ho-tro-tai').hidden = true;
  const gone = structuredClone(SHOWN); gone.site.tools = gone.site.tools.filter((t) => t.key !== 'ho-tro-tai');
  for (const d of [off, gone]) {
    for (const path of ['/tools/ho-tro-tai/', '/tools/ho-tro-tai/index.html', '/tools/ho-tro-tai/?url=x']) {
      const res = await get(d, path), html = await res.text();
      assert.equal(res.status, 404, path);
      assert.ok(html.includes(d.site.notFound.title), path);
      if (d === off) assert.ok(!/youtube|tiktok|ho-tro-tai|tải video/i.test(html), path); // deleting in /admin takes the button of the 404 page out itself
    }
    assert.equal((await get(d, '/tools/ho-tro-tai/', 'HEAD')).status, 404);
  }
  assert.equal((await get(off, '/tools/ho-tro-tai/icon-192.png')).status, 200, 'the data tool uses this icon');
  const on = await get(SHOWN, '/tools/ho-tro-tai/');
  assert.equal(on.status, 200);
  assert.ok((await on.text()).includes('id="vd-url"'));
  const pdf = structuredClone(SHOWN); pdf.site.tools.find((t) => t.key === 'pdf-pro').hidden = true;
  assert.equal((await get(pdf, '/tools/pdf-pro/')).status, 200, 'other hidden tools still open by a direct link');
});

test('the Studio footer links the other tools shown, not the hidden ones', async () => {
  const footer = async (data) => (await (await worker.fetch(new Request('https://manh.info.vn/tools/studio-xu-ly-anh-pro/'), env({ content: { version: 2, data } }))).text()).match(/<footer>[\s\S]*?<\/footer>/)[0];
  const all = await footer(SHOWN);
  for (const s of ['<a href="../pdf-pro/">PDF Pro</a>', '<a href="../tien-ich-tra-cuu-vbhc/">Dữ liệu hành chính</a>', '<a href="../ho-tro-tai/">Tải video</a>']) assert.ok(all.includes(s), s);
  assert.ok(!all.includes('Studio ảnh</a>'), 'not itself');
  const d = structuredClone(SHOWN); d.site.tools.find((t) => t.key === 'ho-tro-tai').hidden = true;
  assert.ok(!(await footer(d)).includes('Tải video') && (await footer(d)).includes('PDF Pro'));
  d.site.tools.forEach((t) => { t.hidden = true; });
  assert.ok(!(await footer(d)).includes('Công cụ khác'));
});

test('a tool page that can be switched off reads the content once', async () => {
  const e = env({ content: { version: '1', savedAt: '', data: SHOWN } }), get0 = e.CONTENT.get;
  let reads = 0;
  e.CONTENT.get = async (...a) => { reads++; return get0(...a); };
  const res = await worker.fetch(new Request('https://manh.info.vn/tools/ho-tro-tai/'), e);
  assert.equal(res.status, 200);
  assert.equal(reads, 1);
});
