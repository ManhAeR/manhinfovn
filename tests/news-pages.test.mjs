// The news pages the Worker builds: /tin/, /tin/<slug>, the home page, /rss.xml, the sitemap. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import * as store from '../src/news/store.js';
import { env } from './fixtures/fake-env.mjs';
import { fakeD1, brokenD1 } from './fixtures/fake-d1.mjs';
import { article } from './fixtures/news.mjs';
import { toolFor, articleAlone } from '../src/render/news.js';
import { DEFAULT } from '../src/content.js';
import { readFileSync } from 'node:fs';

const SITE = 'https://manh.info.vn';
const get = async (e, path, init) => { const res = await worker.fetch(new Request(SITE + path, init), e, {}); return { res, html: await res.text() }; };
async function site(n, over = () => ({})) {
  const db = fakeD1();
  for (let i = 1; i <= n; i++) {
    const { id } = await store.create(db, article({ title: `Bài thử nghiệm số ${i}`, ...over(i) }), { ai: true });
    await store.setStatus(db, id, 'published', { now: new Date(Date.UTC(2026, 10, i, 20)).toISOString() });
  }
  return env({}, { NEWS: db });
}
const main = (html) => html.slice(html.indexOf('<main'), html.indexOf('</main>'));
const slugs = (html) => [...new Set([...main(html).matchAll(/href="[^"]*tin\/([a-z0-9-]+)"/g)].map((m) => m[1]))];

test('the full article: title, text, sources, who wrote it, related ones, the one before and the one after', async () => {
  const e = await site(5);
  const { res, html } = await get(e, '/tin/bai-thu-nghiem-so-3');
  assert.equal(res.status, 200);
  assert.ok(html.includes('<title>Bài thử nghiệm số 3 — MạnhNT</title>'));
  assert.ok(html.includes('<link rel="canonical" href="https://manh.info.vn/tin/bai-thu-nghiem-so-3" />'));
  assert.ok(html.includes('<meta property="og:type" content="article" />'));
  assert.ok(html.includes('<h2 id="muc-1">Nên làm gì</h2>') && html.includes('<li>Sao lưu</li>'));
  assert.ok(html.includes('href="https://www.microsoft.com/vi-vn/"'));
  const foot = /<footer class="tin-foot[^]*?<\/footer>/.exec(html)[0];
  assert.match(foot, /^<footer[^>]*>\s*<p class="tin-tags"><a [^]*?<\/p>\s*<p>Bài do AI soạn, nếu sai <a class="tin-report" [^>]*data-report="Bài thử nghiệm số 3">báo lại tôi\.<\/a><\/p>\s*<button/, 'the tags on a line of their own, then whom to tell');
  assert.ok(!main(html).includes('MạnhNT duyệt') && !html.includes('Báo bài sai'));
  assert.match(main(html), /<\/h1>\s*<p class="tin-by">Đăng lúc <time datetime="2026-11-03T20:00:00.000Z">03:00, 04\/11\/2026<\/time> - Duyệt bởi MạnhNT - Đã xem: 0 lượt\.<\/p>/, 'under the title, by the clock of Viet Nam');
  await e.NEWS.prepare("UPDATE articles SET views = 1234 WHERE slug = 'bai-thu-nghiem-so-3'").bind().run();
  assert.ok((await get(e, '/tin/bai-thu-nghiem-so-3')).html.includes(' - Đã xem: 1.234 lượt.</p>'));
  assert.ok(!main(html).includes('phút đọc'));
  for (const path of ['/', '/tin/', '/tin/bai-thu-nghiem-so-2']) assert.match(main((await get(e, path)).html), /bai-thu-nghiem-so-3">[^<]*<\/a><\/h[23]>\s*<p class="tin-by"><time [^>]*>03:00, 04\/11\/2026<\/time><\/p>/, path);
  assert.match(html, /rel="prev"[^>]*tin\/bai-thu-nghiem-so-2"|tin\/bai-thu-nghiem-so-2"[^>]*rel="prev"/);
  assert.match(html, /rel="next"[^>]*tin\/bai-thu-nghiem-so-4"|tin\/bai-thu-nghiem-so-4"[^>]*rel="next"/);
  assert.ok(html.includes('Bài viết liên quan'));
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
  assert.equal(ld['@type'], 'NewsArticle');
  assert.equal(ld.datePublished, '2026-11-03T20:00:00.000Z');
  assert.equal((html.match(/<h1/g) || []).length, 1);
});

test('the line under the title: the owner wrote it, or it has no date yet', async () => {
  const data = structuredClone(DEFAULT), one = { ...article(), slug: '', status: 'published', published_at: null, ai: 0 };
  assert.match(articleAlone(data, one), /<\/h1>\s*<p class="tin-by">Viết bởi MạnhNT<\/p>/);
  assert.match(articleAlone(data, one), /<p>Nếu bài có chỗ sai, <a class="tin-report" [^>]*>báo lại tôi\.<\/a><\/p>/);
  assert.match(articleAlone(data, { ...one, ai: 1 }), /<p class="tin-by">Duyệt bởi MạnhNT<\/p>/);
  const auto = articleAlone(data, { ...one, ai: 2 }); // no person read it, so no name on it
  assert.match(auto, /<p class="tin-by">AI soạn và kiểm duyệt<\/p>/);
  assert.ok(auto.includes('Bài do AI soạn, nếu sai <a') && !auto.includes('duyệt bởi') && !auto.includes('MạnhNT duyệt'));
});

test('an older article saved with more sources shows the first three', async () => {
  const sources = Array.from({ length: 8 }, (_, i) => ({ title: `Nguồn số ${i + 1}`, url: `https://a.vn/${i + 1}` }));
  const { html } = await get(await site(1, () => ({ sources })), '/tin/bai-thu-nghiem-so-1');
  assert.deepEqual(html.match(/Nguồn số \d/g), ['Nguồn số 1', 'Nguồn số 2', 'Nguồn số 3']);
});

test('no article there: 404; a draft too; HEAD answers like GET', async () => {
  const e = await site(1);
  const { slug } = await store.create(e.NEWS, article({ title: 'Bản nháp chưa đăng' }));
  for (const path of ['/tin/khong-co', '/tin/' + slug, '/tin/a/b', '/tin/A']) assert.equal((await get(e, path)).res.status, 404, path);
  assert.equal((await get(e, '/tin/bai-thu-nghiem-so-1', { method: 'HEAD' })).res.status, 200);
  assert.equal((await get(e, '/tin/khong-co', { method: 'HEAD' })).res.status, 404);
});

test('the text of an article cannot add markup to the page, its head or its data', async () => {
  const evil = '</title></script><script>alert(1)</script><img src=x onerror=alert(1)>"';
  const e = await site(2, () => ({ title: 'Tiêu đề ' + evil, summary: 'Tóm tắt đủ dài để qua phần kiểm tra ' + evil, body: evil, tags: [evil.slice(0, 30)], sources: [{ title: evil, url: 'https://a.vn/' }] }));
  const { slug } = (await store.newest(e.NEWS, 1))[0];
  for (const path of ['/tin/' + slug, '/tin/', '/', '/rss.xml']) {
    const { html } = await get(e, path);
    assert.ok(!html.includes('<script>alert') && !html.includes('<img src=x'), path);
  }
});

test('the list: ten a page, by category, with an address of its own for each page', async () => {
  const e = await site(23, (i) => (i <= 3 ? { category: 'ai' } : {}));
  const one = (await get(e, '/tin/')).html, three = (await get(e, '/tin/?trang=3')).html;
  assert.equal(slugs(one).length, 10);
  assert.ok(one.includes('Xem chi tiết'));
  assert.deepEqual(slugs(three), ['bai-thu-nghiem-so-3', 'bai-thu-nghiem-so-2', 'bai-thu-nghiem-so-1']);
  assert.ok(three.includes('<link rel="canonical" href="https://manh.info.vn/tin/?trang=3" />'));
  const ai = (await get(e, '/tin/?chu-de=ai')).html;
  assert.equal(slugs(ai).length, 3);
  assert.ok(ai.includes('<title>AI — Tin công nghệ — MạnhNT</title>'));
  for (const path of ['/tin/?trang=4', '/tin/?trang=0', '/tin/?trang=x', '/tin/?chu-de=khong-co', '/tin/?chu-de=constructor']) assert.equal((await get(e, path)).res.status, 404, path);
  assert.equal((await get(e, '/tin/?utm_source=zalo')).res.status, 200);
});

test('the home page opens on the news; the frame keeps the other sections', async () => {
  const e = await site(12);
  const { html } = await get(e, '/');
  assert.ok(html.includes('<main id="news-home"'));
  assert.equal(slugs(html).length, 10);
  assert.ok(html.includes('id="home-frame"'));
  assert.equal(JSON.parse(/id="site-data">(.*?)<\/script>/s.exec(html)[1]).news, true);
});

test('no article yet, no database or a database that is down: the home page is the one from before', async () => {
  for (const e of [env({}, { NEWS: fakeD1() }), env(), env({}, { NEWS: brokenD1 })]) {
    const { res, html } = await get(e, '/');
    assert.equal(res.status, 200);
    assert.ok(!html.includes('id="news-home"') && !html.includes('"news":true'));
  }
  const empty = await get(env({}, { NEWS: fakeD1() }), '/tin/');
  assert.equal(empty.res.status, 200);
  assert.ok(empty.html.includes('Chưa có bài viết nào'));
});

test('database down: 503 for the news pages, never "not found"', async () => {
  const e = env({}, { NEWS: brokenD1 });
  for (const path of ['/tin/', '/tin/bai-nao-do', '/rss.xml']) assert.equal((await get(e, path)).res.status, 503, path);
  assert.equal((await get(e, '/sitemap.xml')).res.status, 200);
});

test('rss and sitemap name every article on the web', async () => {
  const e = await site(3);
  await store.create(e.NEWS, article({ title: 'Bản nháp chưa đăng' }));
  const rss = await get(e, '/rss.xml');
  assert.match(rss.res.headers.get('content-type'), /application\/rss\+xml/);
  assert.equal((rss.html.match(/<item>/g) || []).length, 3);
  assert.ok(rss.html.includes('<link>https://manh.info.vn/tin/bai-thu-nghiem-so-3</link>'));
  const map = (await get(e, '/sitemap.xml')).html;
  assert.ok(map.includes('<loc>https://manh.info.vn/tin/</loc>') && map.includes('<loc>https://manh.info.vn/tin/bai-thu-nghiem-so-1</loc>'));
  assert.ok(!map.includes('ban-nhap'));
});

test('every menu leads to the news', async () => {
  const e = await site(1);
  assert.ok((await get(e, '/')).html.includes('href="tin/"'));
  assert.ok((await get(e, '/tools/pdf-pro/')).html.includes('href="../../tin/"'));
});

test('an article about something a tool of the site does ends with that tool', async () => {
  const tools = JSON.parse(readFileSync(new URL('../content/default.json', import.meta.url), 'utf8')).site.tools;
  const pick = (title, tags = [], list = tools) => toolFor(list, { title, summary: '', tags })?.key;
  assert.equal(pick('Cách ghép nhiều tệp PDF'), 'pdf-pro');
  assert.equal(pick('Cảnh báo lừa đảo bằng mã QR'), 'tao-ma-qr');
  assert.equal(pick('Mẹo hay', ['ảnh thẻ']), 'studio');
  assert.equal(pick('Tra cứu mã số thuế cá nhân'), 'tien-ich-vbhc');
  assert.equal(pick('Lỗi này ảnh hưởng tới Windows 11'), undefined);
  assert.equal(pick('Chữ ký số là gì'), undefined);
  const told = (body) => toolFor(tools, { title: 'Bài', summary: '', tags: [], body })?.key;
  assert.equal(told('Mở PDF. Ghép PDF rồi lưu PDF.'), 'pdf-pro', 'a text that keeps naming it');
  assert.equal(told('Có thể lưu thành PDF.'), undefined, 'named in passing');
  assert.equal(pick('pdfium có lỗ hổng'), undefined, 'whole words only');
  assert.equal(pick('Ghép PDF', [], tools.map((t) => ({ ...t, hidden: true }))), undefined, 'a hidden tool is not offered');
  const e = await site(1, () => ({ title: 'Cách ghép nhiều tệp PDF' }));
  assert.match(main((await get(e, '/tin/cach-ghep-nhieu-tep-pdf')).html), /class="[^"]*tin-tool" href="\.\.\/tools\/pdf-pro\/"/);
});
