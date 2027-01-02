// Search, tags, planned and pinned articles, pictures, contents, most read, topics, reasons, the weekly round-up.
// Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import * as store from '../src/news/store.js';
import { markdown, headings } from '../src/news/markdown.js';
import { checkArticle } from '../src/news/validate.js';
import { DEFAULT } from '../src/content.js';
import { env } from './fixtures/fake-env.mjs';
import { fakeD1, brokenD1 } from './fixtures/fake-d1.mjs';
import { article } from './fixtures/news.mjs';

const TOKEN = 'khoa-thu-nghiem-dai-hon-32-ky-tu-0001', LOCAL = 'http://127.0.0.1:8787', SITE = 'https://manh.info.vn';
const HOUR = 3600e3, at = (ms) => new Date(Date.now() + ms).toISOString(), PIC = '/tep/anh-may-tinh-0a1b2c3d.png';
beforeEach(() => { globalThis.fetch = async (url) => { throw new Error('unexpected fetch ' + url); }; });
const make = (extra = {}) => env({}, { NEWS: fakeD1(), NEWS_PUBLISH_TOKEN: TOKEN, ADMIN_DEV_EMAIL: 'dev@local', ...extra });
const call = async (e, path, init = {}, base = SITE) => {
  const res = await worker.fetch(new Request(base + path, init), e, { waitUntil() {} }), text = await res.text();
  let body = null; try { body = JSON.parse(text); } catch { /* a page */ }
  return { status: res.status, html: text, body };
};
const admin = (e, path, method = 'GET', body) => call(e, '/api/admin/tin' + path, { method, headers: { Origin: LOCAL }, body: body && JSON.stringify(body) }, LOCAL);
const bot = (e, body) => call(e, '/api/tin', { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + TOKEN }, body: body && JSON.stringify(body) });
const add = async (e, over, days = 1) => { const a = await store.create(e.NEWS, article(over)); await store.setStatus(e.NEWS, a.id, 'published', { now: at(-days * 24 * HOUR) }); return a; };
const slugs = (html) => [...new Set([...html.slice(html.indexOf('<main')).matchAll(/href="[^"]*tin\/([a-z0-9-]+)"/g)].map((m) => m[1]))];

test('search: no accents needed, every word must be there, in the title, summary or tags', async () => {
  const e = make();
  await add(e, { title: 'Đổi mật khẩu Wi-Fi ở nhà', tags: ['Bảo mật'] });
  await add(e, { title: 'Bàn phím cơ cho người mới', tags: ['Phần cứng'] }, 2);
  const find = async (q) => slugs((await call(e, '/tin/?tim=' + encodeURIComponent(q))).html);
  assert.deepEqual(await find('mat khau'), ['doi-mat-khau-wi-fi-o-nha']);
  assert.deepEqual(await find('KHẨU đổi'), ['doi-mat-khau-wi-fi-o-nha']);
  assert.deepEqual(await find('phan cung'), ['ban-phim-co-cho-nguoi-moi']);
  assert.deepEqual(await find('mật khẩu bàn phím'), []);
  assert.deepEqual(await find('%'), []);
  const none = await call(e, '/tin/?tim=khongthay');
  assert.equal(none.status, 200);
  assert.ok(none.html.includes('Không tìm thấy') && none.html.includes('<meta name="robots" content="noindex" />'));
  const evil = await call(e, '/tin/?tim=' + encodeURIComponent('"><script>alert(1)</script>'));
  assert.ok(!evil.html.includes('<script>alert'));
  assert.equal((await find('')).length, 2, 'an empty box is the plain list');
});

test('a tag opens the articles that carry it, with pages that keep the tag', async () => {
  const e = make();
  for (let i = 1; i <= 12; i++) await add(e, { title: `Bài có thẻ số ${i}`, tags: ['Windows 11'] }, i);
  await add(e, { title: 'Bài không có thẻ đó', tags: ['Khác'] });
  const one = (await call(e, '/tin/?the=windows%2011')).html;
  assert.equal(slugs(one).length, 10);
  assert.ok(one.includes('the=windows+11&amp;trang=2'));
  assert.equal(slugs((await call(e, '/tin/?the=Windows+11&trang=2')).html).length, 2);
  assert.equal((await call(e, '/tin/?the=khong-co')).status, 404);
  assert.ok((await call(e, '/tin/bai-co-the-so-1')).html.includes('href="../tin/?the=Windows+11"'));
});

test('a planned article shows by itself when its time comes, nowhere before', async () => {
  const e = make(), { id, slug } = await store.create(e.NEWS, article());
  const r = await admin(e, `/${id}/status`, 'PUT', { status: 'published', at: at(HOUR) });
  assert.equal(r.status, 200);
  for (const p of ['/tin/' + slug]) assert.equal((await call(e, p)).status, 404);
  for (const p of ['/tin/', '/rss.xml', '/sitemap.xml', '/']) assert.ok(!(await call(e, p)).html.includes(slug), p);
  await e.NEWS.prepare('UPDATE articles SET published_at = ? WHERE id = ?').bind(at(-1000), id).run();
  assert.equal((await call(e, '/tin/' + slug)).status, 200);
});

test('a planned time must be a real one, to come, within a year; an article on the web cannot be planned', async () => {
  const e = make(), { id } = await store.create(e.NEWS, article());
  for (const x of [at(-HOUR), at(400 * 24 * HOUR), 'mai', 5]) assert.equal((await admin(e, `/${id}/status`, 'PUT', { status: 'published', at: x })).status, 400, String(x));
  await admin(e, `/${id}/status`, 'PUT', { status: 'published', at: at(HOUR) });
  const now = await admin(e, `/${id}/status`, 'PUT', { status: 'published' });
  assert.ok(now.body.published_at <= at(0), 'publishing at once does not wait for the planned time');
  assert.equal((await admin(e, `/${id}/status`, 'PUT', { status: 'published', at: at(HOUR) })).status, 400);
  const other = (await store.create(e.NEWS, article({ title: 'Bài hẹn giờ rồi thôi' }))).id;
  await admin(e, `/${other}/status`, 'PUT', { status: 'published', at: at(HOUR) });
  assert.equal((await admin(e, `/${other}/status`, 'PUT', { status: 'draft' })).body.published_at, null, 'a plan taken back leaves no date');
});

test('one pinned article leads the home page and is not shown twice', async () => {
  const e = make(), made = [];
  for (let i = 1; i <= 12; i++) made.push(await add(e, { title: `Bài trang chủ số ${i}` }, i));
  await admin(e, `/${made[2].id}/pin`, 'PUT', { on: true });
  await admin(e, `/${made[11].id}/pin`, 'PUT', { on: true });
  let list = slugs((await call(e, '/')).html);
  assert.equal(list[0], 'bai-trang-chu-so-12', 'the last one pinned, however old');
  assert.equal(list.length, 11);
  await admin(e, `/${made[2].id}/pin`, 'PUT', { on: true });
  const html = (await call(e, '/')).html;
  assert.equal(slugs(html)[0], 'bai-trang-chu-so-3');
  assert.equal(slugs(html).length, 10);
  assert.equal(html.split('tin/bai-trang-chu-so-3"').length, 2);
  await admin(e, `/${made[2].id}/status`, 'PUT', { status: 'removed' });
  assert.equal((await store.byId(e.NEWS, made[2].id)).pinned, 0);
  assert.equal((await admin(e, `/${made[2].id}/pin`, 'PUT', { on: true })).status, 400, 'only an article on the web');
  assert.equal((await admin(e, '/999/pin', 'PUT', { on: true })).status, 404);
});

test('a change to an article on the web is dated; one to a draft is not', async () => {
  const e = make(), { id, slug } = await store.create(e.NEWS, article());
  const edit = async (title) => admin(e, '/' + id, 'PUT', { ...article({ title }), updated_at: (await store.byId(e.NEWS, id)).updated_at });
  assert.equal((await edit('Tiêu đề khi còn là nháp')).body.edited_at, null);
  await store.setStatus(e.NEWS, id, 'published', { now: at(-48 * HOUR) });
  assert.ok(!(await call(e, '/tin/' + slug)).html.includes('Chỉnh sửa bởi'));
  assert.ok((await edit('Tiêu đề sửa khi đã đăng')).body.edited_at);
  const { html } = await call(e, '/tin/' + slug);
  assert.match(html, /<\/h1>\s*<p class="tin-by">Đăng lúc <time [^>]*>\d\d:\d\d, [\d/]{10}<\/time> - Chỉnh sửa bởi MạnhNT lúc <time [^>]*>\d\d:\d\d, [\d/]{10}<\/time> - Đã xem: 0 lượt\.<\/p>/);
  assert.ok(JSON.parse(/ld\+json">(.*?)<\/script>/s.exec(html)[1]).dateModified > at(-HOUR));
});

test('pictures: only from the file store, always with words for them', async () => {
  const body = article().body, probs = (b, o) => checkArticle(article({ body: body + '\n\n' + b }), o).problems.map((p) => p.path);
  assert.ok(markdown(`![Cửa sổ "cài đặt"](${PIC})`).includes(`<figure><img src="${PIC}" alt="Cửa sổ &quot;cài đặt&quot;" loading="lazy"><figcaption>`));
  assert.ok(!markdown('![x](https://a.vn/x.png)').includes('<img'));
  assert.deepEqual(probs(`![Cửa sổ](${PIC})`), []);
  assert.deepEqual(probs(`![](${PIC})`), ['body']);
  assert.deepEqual(probs('![Ảnh](https://a.vn/x.png)'), ['body']);
});

test('a picture used by an article cannot be deleted', async () => {
  const e = make();
  e.kv.set('file:' + PIC.slice(5), 'x');
  await store.create(e.NEWS, article({ body: article().body + `\n\n![Ảnh](${PIC})` }));
  const del = (x) => call(x, '/api/admin/files/' + PIC.slice(5), { method: 'DELETE', headers: { Origin: LOCAL } }, LOCAL);
  const r = await del(e);
  assert.equal(r.status, 409);
  assert.ok(r.body.error.includes(article().title));
  assert.equal((await del(make({ NEWS: brokenD1 }))).status, 503, 'unknown is not "unused"');
});

test('contents: long articles only, each line leads to its heading', async () => {
  const e = make(), long = ['Một', 'Hai <b>', 'Ba'].map((h) => `## ${h}\n\n${'từ '.repeat(220)}`).join('\n\n');
  const a = await add(e, { title: 'Bài dài có mục lục', body: long }), b = await add(e, { title: 'Bài ngắn không mục lục' });
  const html = (await call(e, '/tin/' + a.slug)).html;
  for (let i = 1; i <= 3; i++) assert.ok(html.includes(`href="#muc-${i}"`) && html.includes(`<h2 id="muc-${i}">`), String(i));
  assert.ok(!html.includes('Hai <b>'));
  assert.ok(!(await call(e, '/tin/' + b.slug)).html.includes('href="#muc-1"'));
  assert.deepEqual(headings('## A **đậm**\n\n```\n## không phải\n```\n\n### nhỏ\n\n## B'), ['A **đậm**', 'B']);
});

test('the page offers listening (while the tool is on the menu), reporting, and a share picture for each article and category', async () => {
  const e = make(), a = await add(e, { category: 'bao-mat' }), html = (await call(e, '/tin/' + a.slug)).html;
  assert.ok(html.includes('data-listen') && html.includes('href="../tools/doc-van-ban/"'));
  assert.ok(html.includes('data-report=') && html.includes('src="../js/tin.js"'));
  assert.ok(html.includes('og:image" content="https://manh.info.vn/tin/anh/' + a.slug + '.jpg"'));
  assert.ok((await call(e, '/tin/?chu-de=ai')).html.includes('og/og-tin-ai.jpg'));
  const d = structuredClone(DEFAULT); d.site.tools.find((t) => t.href.includes('doc-van-ban')).hidden = true;
  const off = env({ content: { version: 1, data: d } }, { NEWS: e.NEWS });
  assert.ok(!(await call(off, '/tin/' + a.slug)).html.includes('data-listen'));
});

test('views: counted for articles on the web, from this site, within the limit; no address is kept', async () => {
  const keys = [], e = make({ VIEW_LIMIT: { limit: async ({ key }) => { keys.push(key); return { success: keys.length < 4 }; } } });
  const a = await add(e), draft = await store.create(e.NEWS, article({ title: 'Bản nháp không đếm' }));
  const see = (slug, origin = SITE) => call(e, '/api/tin/xem', { method: 'POST', headers: { Origin: origin, 'CF-Connecting-IP': '1.2.3.4', 'Content-Length': '60' }, body: JSON.stringify({ slug }) });
  assert.equal((await see(a.slug)).status, 204);
  assert.equal((await see(draft.slug)).status, 204);
  assert.equal((await see(a.slug, 'https://a.vn')).status, 403);
  assert.equal((await see(a.slug)).status, 204);
  assert.equal((await see(a.slug)).status, 204);
  assert.deepEqual([(await store.byId(e.NEWS, a.id)).views, (await store.byId(e.NEWS, draft.id)).views], [2, 0]);
  assert.ok(!JSON.stringify(await store.byId(e.NEWS, a.id)).includes('1.2.3.4'));
  assert.equal((await call(e, '/api/tin/xem')).status, 405);
  assert.equal((await call(e, '/api/tin/xem', { method: 'POST', headers: { Origin: SITE, 'Content-Length': '1' }, body: '{' })).status, 400);
  for (const size of [{}, { 'Content-Length': '1001' }]) {
    const req = new Request(SITE + '/api/tin/xem', { method: 'POST', headers: { Origin: SITE, ...size }, body: JSON.stringify({ slug: a.slug }) });
    assert.equal((await worker.fetch(req, e, {})).status, 413);
    assert.equal(req.bodyUsed, false, 'a big body is refused unread');
  }
});

test('most read: the last 30 days, from three articles on', async () => {
  const e = make(), ids = [];
  for (let i = 1; i <= 4; i++) ids.push((await add(e, { title: `Bài đọc nhiều số ${i}` }, i === 4 ? 40 : i)).id);
  const view = (id, n) => e.NEWS.prepare('UPDATE articles SET views = ? WHERE id = ?').bind(n, id).run();
  await view(ids[0], 5); await view(ids[1], 9); await view(ids[3], 99);
  assert.ok(!(await call(e, '/')).html.includes('Đọc nhiều'));
  await view(ids[2], 1);
  e.kv.delete('news:numbers'); // kept for an hour
  const html = (await call(e, '/')).html, part = html.slice(html.indexOf('Đọc nhiều'));
  assert.deepEqual([...part.slice(0, part.indexOf('</section>')).matchAll(/tin\/(bai-[a-z0-9-]+)"/g)].map((m) => m[1].at(-1)), ['2', '1', '3']);
  assert.ok(!(await call(e, '/tin/?chu-de=ai')).html.includes('Đọc nhiều'));
});

test('topics go from the owner to the assistant', async () => {
  const e = make(), made = await admin(e, '/chu-de', 'POST', { text: '  Cách sao lưu ảnh điện thoại ' });
  assert.equal(made.status, 201);
  assert.equal((await admin(e, '/chu-de', 'POST', { text: 'abc' })).status, 400);
  assert.deepEqual((await bot(e)).body.topics, ['Cách sao lưu ảnh điện thoại']);
  assert.equal((await admin(e, '')).body.topics.length, 1);
  assert.equal((await admin(e, '/chu-de/' + made.body.id, 'DELETE')).status, 200);
  assert.deepEqual((await bot(e)).body.topics, []);
  for (let i = 0; i < 20; i++) await admin(e, '/chu-de', 'POST', { text: 'Chủ đề số ' + i });
  assert.equal((await admin(e, '/chu-de', 'POST', { text: 'Chủ đề thừa' })).status, 400);
  assert.equal((await call(e, '/api/admin/tin/chu-de', { method: 'POST', body: '{}' })).status, 403);
});

test('the reason a draft was turned down reaches the assistant, and goes when the article is used after all', async () => {
  const e = make(), { id } = await store.create(e.NEWS, article(), { ai: true });
  await admin(e, `/${id}/status`, 'PUT', { status: 'removed', reason: ' Tin đã cũ ' });
  assert.equal((await bot(e)).body.items[0].reason, 'Tin đã cũ');
  assert.equal((await admin(e, `/${id}/status`, 'PUT', { status: 'removed', reason: 'a'.repeat(301) })).status, 400);
  await admin(e, `/${id}/status`, 'PUT', { status: 'draft' });
  assert.equal((await store.byId(e.NEWS, id)).reason, '');
});

test('the weekly round-up may name articles of this site, only ones on the web', async () => {
  const e = make(), a = await add(e), draft = await store.create(e.NEWS, article({ title: 'Bản nháp chưa đăng đâu' }));
  const week = (title, url, body = article().body) => bot(e, article({ title, body, sources: [{ title: 'Bài trên trang', url }] }));
  assert.equal((await week('Tin công nghệ trong tuần', '/tin/' + a.slug, article().body + `\n\n[Đọc bài](/tin/${a.slug})`)).status, 201);
  assert.equal((await week('Tin công nghệ tuần sau', '/tin/' + a.slug)).status, 201, 'an article may be named again');
  assert.equal((await week('Tin công nghệ sai link', '/tin/khong-co')).status, 400);
  assert.equal((await week('Tin công nghệ link nháp', '/tin/' + draft.slug)).status, 400);
  assert.equal((await week('Tin công nghệ link sai trong bài', '/tin/' + a.slug, article().body + '\n\n[Đọc](/tin/khong-co)')).status, 400);
  const sent = (await bot(e)).body.items;
  assert.deepEqual([sent.find((x) => x.title === article().title).link, sent.find((x) => x.status === 'draft').link], ['/tin/' + a.slug, undefined]);
  assert.ok(markdown('[Đọc](/tin/a-b)').includes('<a href="/tin/a-b">Đọc</a>'));
  assert.ok(!markdown('[Đọc](/admin)').includes('<a'));
});

test('words for the contact form are taken by the page that has the form, not by the home page around it', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../public/js/home.js', import.meta.url), 'utf8');
  const region = /\/\/ #region contact-prefill[\s\S]*?\/\/ #endregion contact-prefill/.exec(src);
  assert.ok(region, 'contact-prefill region not found in home.js');
  const kept = { 'contact-prefill': '{"topic":"a","message":"b"}' };
  const { takePrefill } = new Function('sessionStorage', region[0] + '\nreturn { takePrefill };')({ getItem: (k) => kept[k] ?? null, removeItem: (k) => { delete kept[k]; } });
  assert.equal(takePrefill(null), null);
  assert.deepEqual(takePrefill({}), { topic: 'a', message: 'b' }, 'still there after the outer page asked');
  assert.equal(takePrefill({}), null, 'used once');
});

test('the picture of an article: on its page, in the lists and when its link is shared', async () => {
  const e = env({}, { NEWS: fakeD1(), NEWS_PUBLISH_TOKEN: 'khoa-thu-nghiem-dai-hon-32-ky-tu-0001' }), auth = { Authorization: 'Bearer khoa-thu-nghiem-dai-hon-32-ky-tu-0001' };
  const api = async (path, body) => { const r = await worker.fetch(new Request('https://manh.info.vn/api/tin' + path, body ? { method: 'POST', headers: auth, body } : { headers: auth }), e, { waitUntil() {} }); return { status: r.status, body: await r.json() }; };
  const page = async (path) => (await worker.fetch(new Request('https://manh.info.vn' + path), e, { waitUntil() {} })).text();
  globalThis.fetch = async () => new Response('{"ok":true}');
  assert.equal((await api('')).body.image, true, 'the assistant asks before it sends one');
  const { href } = (await api('?anh=bia.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9]))).body;
  const send = (over) => api('', JSON.stringify({ ...article(), ...over }));
  for (const image of ['https://a.vn/x.jpg', '/tep/a-12345678.pdf', 5]) assert.equal((await send({ image })).status, 400, String(image));
  assert.equal((await send({ image: '/tep/khong-co-12345678.jpg' })).status, 400, 'never uploaded');
  const { slug, id } = (await send({ image: href })).body;
  assert.ok((await page('/tin/' + slug)).includes(`<img class="tin-hero" src="${href}"`));
  assert.ok((await page('/tin/' + slug)).includes(`content="https://manh.info.vn${href}"`));
  assert.ok((await page('/tin/')).includes(`<img src="${href}"`));
  // the editor of the admin page does not send it: it stays
  const one = await store.byId(e.NEWS, id);
  const { image: _, ...typed } = one;
  assert.ok(await store.update(e.NEWS, id, typed, one.updated_at));
  assert.equal((await store.byId(e.NEWS, id)).image, href);
  assert.equal((await store.usingFile(e.NEWS, href)).title, one.title, 'a picture in use is not deleted');
  const plain = (await send({ title: 'Bài không có ảnh đại diện riêng', sources: [{ title: 'B', url: 'https://b.vn/1' }] })).body;
  assert.ok(!(await page('/tin/' + plain.slug)).includes('tin-hero'));
  const kho = (await api('?kho=1')).body;
  assert.deepEqual([kho.files, kho.bytes, kho.max], [1, 5, 1e9]);
});

test('where a picture comes from stands in its caption', () => {
  const src = 'Ảnh: [Bàn phím](https://a.vn/x) của An, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)';
  const html = markdown(`Mở.\n\n![Bàn phím](${PIC})\n${src}\n\nẢnh: một đoạn thường.`);
  assert.match(html, /<figcaption>Bàn phím<small>Ảnh: <a href="https:\/\/a\.vn\/x"[^>]*>Bàn phím<\/a> của An, <a [^>]*>CC BY 2\.0<\/a><\/small><\/figcaption><\/figure>/);
  assert.ok(html.includes('<p>Ảnh: một đoạn thường.</p>'));
});

test('where a reader came from is counted by kind, never kept as it is', async () => {
  const e = make(), a = await add(e);
  const see = (ref) => call(e, '/api/tin/xem', { method: 'POST', headers: { Origin: SITE, 'Content-Length': '60' }, body: JSON.stringify({ slug: a.slug, ref }) });
  for (const ref of ['l.facebook.com', 'm.facebook.com', 'www.google.com.vn', 'com.google.android.googlequicksearchbox', 'coccoc.com', 'manh.info.vn', '', 'mail.google.com', 'facebook.com.la.vn', "x'); DROP TABLE articles"]) assert.equal((await see(ref)).status, 204, ref);
  for (const ref of [undefined, 5]) assert.equal((await see(ref)).status, 204); // a page opened before this was added: counted, no kind
  const row = await store.byId(e.NEWS, a.id);
  assert.equal(row.views, 12);
  assert.deepEqual(row.ways, { facebook: 2, search: 3, site: 1, direct: 1, other: 3 });
});
