// Articles coming in: /api/tin (the assistant's key) and /api/admin/tin (the owner). Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import worker from '../src/index.js';
import * as store from '../src/news/store.js';
import { env } from './fixtures/fake-env.mjs';
import { fakeD1, brokenD1 } from './fixtures/fake-d1.mjs';
import { article } from './fixtures/news.mjs';

const TOKEN = 'khoa-thu-nghiem-dai-hon-32-ky-tu-0001', LOCAL = 'http://127.0.0.1:8787';
let telegram, waits;
beforeEach(() => {
  telegram = []; waits = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://api.telegram.org/')) { telegram.push(JSON.parse(init.body).text); return new Response('{"ok":true}'); }
    throw new Error('unexpected fetch ' + url);
  };
});
const make = (extra = {}) => env({}, { NEWS: fakeD1(), NEWS_PUBLISH_TOKEN: TOKEN, TELEGRAM_BOT_TOKEN: '1:a', TELEGRAM_CHAT_ID: '2', ...extra });
const call = async (e, path, init = {}, base = 'https://manh.info.vn') => {
  const res = await worker.fetch(new Request(base + path, init), e, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return { res, status: res.status, body: await res.clone().json().catch(() => null) };
};
const send = (e, body, token = TOKEN) => call(e, '/api/tin', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const nth = (i) => article({ title: `Bài gửi tự động số ${i}`, sources: [{ title: 'Nguồn', url: `https://a.vn/${i}` }] });

test('the key puts an article, approved on Telegram before, on the web at once; the owner is told', async () => {
  const e = make();
  const { status, body } = await send(e, { ...article(), status: 'draft', published_at: '2026-01-01' });
  assert.equal(status, 201);
  assert.equal(body.link, '/tin/' + body.slug);
  assert.equal((await call(e, body.link)).status, 200);
  const row = await store.byId(e.NEWS, body.id);
  assert.deepEqual([row.status, row.ai, row.published_at], ['published', 1, row.created_at]);
  assert.equal(telegram.length, 1);
  assert.ok(telegram[0].includes(article().title) && telegram[0].includes('ĐÃ ĐĂNG') && telegram[0].includes('https://manh.info.vn' + body.link));
  assert.equal((await send(e, article())).status, 409, 'the same source twice');
  assert.equal((await send(e, article({ sources: [] }))).status, 400);
});

test('an article no person read says so, and counts in the day like the others', async () => {
  const e = make();
  assert.equal((await call(e, '/api/tin', { headers: { Authorization: 'Bearer ' + TOKEN } })).body.auto, true, 'the assistant asks first');
  const { body } = await send(e, { ...article(), auto: true }), row = await store.byId(e.NEWS, body.id);
  assert.equal(row.ai, 2);
  assert.ok((await (await call(e, body.link)).res.text()).includes('AI soạn và kiểm duyệt'));
  assert.equal(await store.aiBetween(e.NEWS, '2000-01-01', '2100-01-01'), 1);
  assert.equal((await store.byId(e.NEWS, (await send(e, { ...nth(2), auto: 'true' })).body.id)).ai, 1);
});

test('no key, a wrong one, or none set on the site: refused before anything is read', async () => {
  const e = make();
  for (const h of [{}, { Authorization: 'Bearer sai' }, { Authorization: TOKEN }, { Authorization: 'Bearer ' }]) {
    assert.equal((await call(e, '/api/tin', { headers: h })).status, 401);
    assert.equal((await call(e, '/api/tin', { method: 'POST', headers: h, body: '{}' })).status, 401);
  }
  for (const NEWS_PUBLISH_TOKEN of [undefined, '', 'ngan']) assert.equal((await send(make({ NEWS_PUBLISH_TOKEN }), article(), NEWS_PUBLISH_TOKEN || '')).status, 401, 'a missing or short key opens nothing');
  assert.equal((await send(make({ NEWS_PUBLISH_TOKEN: undefined, NEWS_TOKEN: TOKEN }), article())).status, 401, 'the former key for drafts opens nothing');
});

test('the key reads what was written lately, and can change nothing', async () => {
  const e = make();
  await send(e, article());
  const { status, body, res } = await call(e, '/api/tin', { headers: { Authorization: 'Bearer ' + TOKEN } });
  assert.equal(status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual([body.items[0].title, body.items[0].status, body.items[0].sources], [article().title, 'published', ['https://www.microsoft.com/vi-vn/']]);
  assert.ok(body.categories['bao-mat']);
  for (const method of ['PUT', 'DELETE', 'PATCH']) assert.equal((await call(e, '/api/tin', { method, headers: { Authorization: 'Bearer ' + TOKEN } })).status, 405);
  assert.equal((await call(e, '/api/admin/tin', { headers: { Authorization: 'Bearer ' + TOKEN } })).status, 403);
});

test('bad articles, repeated sources and too many a day are refused with a reason', async () => {
  const e = make();
  const bad = await send(e, article({ title: 'x', category: 'y' }));
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.body.problems.map((p) => p.path), ['title', 'category']);
  assert.equal((await send(e, '{')).status, 400);
  assert.equal((await send(e, 'x'.repeat(400000))).status, 413);
  for (let i = 1; i <= 30; i++) assert.equal((await send(e, nth(i))).status, 201);
  assert.equal((await send(e, nth(1))).status, 409);
  assert.equal((await send(e, nth(31))).status, 429);
});

test('two articles may share a page they both compared with, not their main source', async () => {
  const e = make(), shared = { title: 'Trang chung', url: 'https://c.vn/chung' }, from = (i, ...urls) => ({ ...nth(i), sources: urls });
  const one = { title: 'Tin một', url: 'https://a.vn/tin-1' }, two = { title: 'Tin hai', url: 'https://a.vn/tin-2' };
  assert.equal((await send(e, from(1, one, shared))).status, 201);
  assert.equal((await send(e, from(2, two, shared))).status, 201);
  assert.equal((await send(e, from(3, one, two))).status, 409);
});

test('the assistant sends the pictures of an article first, then the article that shows them', async () => {
  const e = make(), jpg = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
  const put = (body, name = 'Nút Search.jpg', token = TOKEN) => call(e, '/api/tin?anh=' + encodeURIComponent(name), { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body });
  assert.equal((await call(e, '/api/tin', { headers: { Authorization: 'Bearer ' + TOKEN } })).body.pictures, true, 'the assistant asks before it offers pictures');
  const { status, body } = await put(jpg);
  assert.equal(status, 201);
  assert.match(body.href, /^\/tep\/nut-search-[0-9a-f]{8}\.jpg$/);
  assert.equal((await put(jpg, 'a.jpg', 'sai')).status, 401);
  assert.equal((await put(new TextEncoder().encode('<svg>'))).status, 400);
  assert.equal((await put(new TextEncoder().encode('%PDF-1'), 'a.pdf')).status, 400, 'pictures only, not files');
  assert.equal((await put(new Uint8Array(3 * 1024 * 1024).fill(0xff))).status, 413);
  const withPic = (href, i) => ({ ...nth(i), body: article().body + `\n\n![Nút Search](${href})` });
  const sent = await send(e, withPic(body.href, 1));
  assert.equal(sent.status, 201);
  assert.ok((await (await call(e, sent.body.link)).res.text()).includes(`<figure><img src="${body.href}"`));
  const missing = await send(e, withPic('/tep/khong-co-00000000.jpg', 2));
  assert.equal(missing.status, 400);
  assert.match(missing.body.error, /khong-co/);
  assert.equal((await send(e, withPic('https://a.vn/x.jpg', 3))).status, 400);
});

test('database down or missing: 503, in JSON', async () => {
  for (const NEWS of [brokenD1, undefined]) assert.equal((await send(make({ NEWS }), article())).status, 503);
});

const DEV = { ADMIN_DEV_EMAIL: 'dev@local' };
const admin = (e, path, method = 'GET', body, origin = LOCAL) => call(e, '/api/admin/tin' + path, { method, headers: { Origin: origin }, body: body && JSON.stringify(body) }, LOCAL);

test('the owner writes, edits, publishes and takes down an article', async () => {
  const e = make(DEV);
  const made = await admin(e, '', 'POST', article({ sources: [] }));
  assert.equal(made.status, 201);
  const { id, slug, updated_at } = made.body;
  assert.equal(made.body.ai, 0);
  const saved = await admin(e, '/' + id, 'PUT', { ...article({ title: 'Tiêu đề đã sửa lại' }), updated_at });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.slug, slug);
  assert.equal((await admin(e, '/' + id, 'PUT', { ...article(), updated_at: '2020-01-01T00:00:00.000Z' })).status, 409);
  assert.equal((await admin(e, '/' + id, 'PUT', { ...article({ title: '' }), updated_at: saved.body.updated_at })).status, 400);
  assert.equal((await admin(e, `/${id}/status`, 'PUT', { status: 'published' })).body.status, 'published');
  assert.equal((await call(e, '/tin/' + slug)).status, 200);
  assert.equal((await admin(e, `/${id}/status`, 'PUT', { status: 'removed' })).status, 200);
  assert.equal((await call(e, '/tin/' + slug)).status, 404);
  assert.equal((await admin(e, `/${id}/status`, 'PUT', { status: 'x' })).status, 400);
  const list = await admin(e, '');
  assert.equal(list.body.items.length, 1);
  assert.equal((await admin(e, '/' + id)).body.body, article().body.trim());
  for (const p of ['/99', '/abc']) assert.equal((await admin(e, p)).status, 404);
  assert.equal((await admin(e, '/99/status', 'PUT', { status: 'published' })).status, 404);
  assert.equal((await admin(e, '/' + id, 'DELETE')).status, 405);
});

test('writes from another site and visitors without a login are refused', async () => {
  const e = make(DEV);
  assert.equal((await admin(e, '', 'POST', article(), 'https://a.vn')).status, 403);
  assert.equal((await call(e, '/api/admin/tin')).status, 403);
  assert.equal((await admin(make({ ...DEV, NEWS: brokenD1 }), '')).status, 503);
});

test('the article being typed is drawn as on the web, kept nowhere, and nothing in it runs', async () => {
  const e = make(DEV), look = (body) => admin(e, '/xem', 'POST', body);
  const { status, body } = await look(article({ title: 'Đang gõ <b>dở</b>', body: '## Một mục\n\n**Đậm** <script>x</script>', sources: [{ title: 'Nguồn một', url: 'https://a.vn/' }, { title: 'Xấu', url: 'javascript:alert(1)' }] }));
  assert.equal(status, 200);
  for (const part of ['Đang gõ &lt;b&gt;dở', '<strong>Đậm</strong>', '>Một mục</h2>', 'href="https://a.vn/"']) assert.ok(body.html.includes(part), part);
  assert.ok(!/<script|javascript:|NaN|undefined|null|chưa hiện trên web/.test(body.html));
  assert.equal((await look({})).status, 200, 'an empty form too');
  assert.equal((await store.all(e.NEWS)).length, 0);
  assert.equal((await admin(e, '/xem')).status, 405);
  assert.equal((await admin(e, '')).body.aDay, 30, 'the list says how many the assistant may send a day');
});

test('the preview shows a draft to the owner only', async () => {
  const e = make(DEV), { slug } = await store.create(e.NEWS, article());
  const { res, status } = await call(e, '/admin/xem-truoc/tin/' + slug, {}, LOCAL);
  assert.equal(status, 200);
  const html = await res.text();
  assert.ok(html.includes(article().title) && html.includes('Bản xem trước'));
  assert.equal((await call(e, '/admin/xem-truoc/tin/' + slug)).status, 403);
  assert.equal((await call(e, '/admin/xem-truoc/tin/khong-co', {}, LOCAL)).status, 404);
  await store.setStatus(e.NEWS, (await store.bySlug(e.NEWS, slug, { any: true })).id, 'published');
  assert.ok((await (await call(e, '/admin/xem-truoc/index.html', {}, LOCAL)).res.text()).includes('id="news-home"'));
});

test('the assistant sees the 180 newest articles, the owner every one', async () => {
  const e = make(DEV), at = (i) => new Date(Date.UTC(2026, 0, 1) + i * 3600e3).toISOString();
  for (let i = 0; i < 1100; i++) await store.create(e.NEWS, nth(i), { ai: true, now: at(i) });
  const seen = (await call(e, '/api/tin', { headers: { Authorization: 'Bearer ' + TOKEN } })).body.items;
  assert.deepEqual([seen.length, seen[0].title, seen[0].sources], [180, nth(1099).title, ['https://a.vn/1099']]);
  assert.equal((await call(e, '/api/tin?nhieu=1', { headers: { Authorization: 'Bearer ' + TOKEN } })).body.items.length, 1000);
  const { items } = (await admin(e, '')).body;
  assert.deepEqual([items.length, items.at(-1).title, items[0].sources], [1100, nth(0).title, undefined], 'the list does not show the sources: they are not sent');
});

const soon = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const list = async (e) => (await call(e, '/api/tin', { headers: { Authorization: 'Bearer ' + TOKEN } })).body.items;

test('a planned article shows by itself at its time; the assistant may drop it or bring it forward until then, never after', async () => {
  const e = make(), at = soon(2);
  const { status, body } = await send(e, { ...nth(1), at });
  assert.deepEqual([status, body.at, (await call(e, body.link)).status], [201, at, 404]);
  assert.ok(telegram[0].includes('HẸN ĐĂNG') && !telegram[0].includes('ĐÃ ĐĂNG'));
  const [seen] = await list(e);
  assert.deepEqual([seen.link, seen.published_at, seen.views], [body.link, at, 0], 'named to the assistant, which may have lost the answer');
  assert.equal((await send(e, { slug: body.slug, plan: 'now' })).status, 200);
  assert.equal((await call(e, body.link)).status, 200);
  for (const plan of ['now', 'drop']) assert.equal((await send(e, { slug: body.slug, plan })).status, 409, 'on the web: no longer a plan');
  assert.equal((await call(e, body.link)).status, 200);
  const two = (await send(e, { ...nth(2), at })).body;
  assert.equal((await send(e, { slug: two.slug, plan: 'drop' })).status, 200);
  assert.deepEqual([(await store.byId(e.NEWS, two.id)).status, (await store.byId(e.NEWS, two.id)).published_at], ['removed', null]);
  assert.equal((await send(e, { slug: two.slug, plan: 'x' })).status, 400);
  const own = await store.create(e.NEWS, article());
  await store.setStatus(e.NEWS, own.id, 'published', { at });
  assert.equal((await send(e, { slug: own.slug, plan: 'drop' })).status, 409, 'the plan of the owner is not the assistant\'s');
  for (const bad of ['x', '2020-01-01T00:00:00Z', 5]) assert.equal((await send(e, { ...nth(3), at: bad })).status, 400);
});

test('a planned article counts on the day it shows', async () => {
  const e = make(), later = soon(72);
  for (let i = 1; i <= 30; i++) assert.equal((await send(e, { ...nth(i), at: later })).status, 201);
  assert.equal((await send(e, { ...nth(31), at: later })).status, 429);
  assert.equal((await send(e, nth(32))).status, 201);
});

test('the words of the owner need no source; news still does', async () => {
  const e = make(), hello = (i) => article({ title: `Chúc mừng năm mới lần ${i}`, sources: [], own: true });
  const { status, body } = await send(e, hello(1));
  assert.deepEqual([status, (await call(e, body.link)).status], [201, 200]);
  assert.equal((await send(e, hello(2))).status, 201);
  assert.equal((await send(e, { ...hello(3), own: 'yes' })).status, 400);
});

test('an update goes on top of an article of the assistant that is on the web, the rest stays', async () => {
  const e = make(), { body } = await send(e, article()), text = 'Bản 26.8.5 đã ra ngày 05/01/2027, bạn nên cài bản này.';
  assert.equal((await send(e, { slug: body.slug, add: text })).status, 200);
  const row = await store.byId(e.NEWS, body.id);
  assert.match(row.body, /^\*\*Cập nhật \d\d\/\d\d\/\d{4}:\*\* Bản 26\.8\.5/);
  assert.ok(row.body.endsWith(article().body.trim()) && row.edited_at && row.title === article().title);
  for (const add of ['ngắn', 'x'.repeat(1501), text + '\n\n![a](/tep/a-00000000.png)', 5]) assert.equal((await send(e, { slug: body.slug, add })).status, 400);
  const own = await store.create(e.NEWS, nth(9), { publish: true });
  for (const slug of [own.slug, 'khong-co', 5]) assert.equal((await send(e, { slug, add: text })).status, 404);
});

test('an article from before the limit of three sources takes an update too, and keeps them all', async () => {
  const e = make(), sources = Array.from({ length: 8 }, (_, i) => ({ title: `Nguồn ${i}`, url: `https://a.vn/cu-${i}` }));
  const { id, slug } = await store.create(e.NEWS, article({ sources }), { ai: true, publish: true });
  assert.equal((await send(e, { slug, add: 'Hãng đã phát hành bản vá mới cho lỗi này.' })).status, 200);
  const row = await store.byId(e.NEWS, id);
  assert.match(row.body, /^\*\*Cập nhật/);
  assert.deepEqual(row.sources, sources);
});

test('a share picture of its own', async () => {
  const e = make(), jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000)]);
  const { body } = await send(e, { ...article(), cover: jpg.toString('base64') });
  const html = await (await call(e, body.link)).res.text(), href = `/tin/anh/${body.slug}.jpg`;
  assert.ok(html.includes(`content="https://manh.info.vn${href}"`));
  const pic = await call(e, href);
  assert.deepEqual([pic.status, pic.res.headers.get('content-type'), (await pic.res.arrayBuffer()).byteLength], [200, 'image/jpeg', jpg.length]);
  assert.equal((await call(e, '/tin/anh/khong-co.jpg')).status, 404);
  for (const cover of ['PHNjcmlwdD4=', '***', 5, Buffer.concat([jpg, Buffer.alloc(200 * 1024)]).toString('base64')]) assert.equal((await send(e, { ...nth(2), cover })).status, 400);
  const plain = (await send(e, nth(3))).body;
  assert.equal((await (await call(e, `/tin/anh/${plain.slug}.jpg`)).res.arrayBuffer()).byteLength, statSync(new URL('../public/og/og-tin-windows-office.jpg', import.meta.url)).size, 'none sent: the picture of the category');
});

test('a dead link is changed in the words and the sources, other links stay', async () => {
  const from = 'https://a.vn/cu', to = 'https://a.vn/moi';
  const e = make(), { body } = await send(e, article({ body: article().body + `\n\nXem [trang hãng](${from}), [trang con](${from}/2) và [bản khác](${from}?b=1).`, sources: [{ title: 'Hãng', url: from }, { title: 'Khác', url: 'https://b.vn/x' }] }));
  const swap = (s, slug = body.slug) => send(e, { slug, swap: s });
  assert.equal((await swap({ from, to })).status, 200);
  const row = await store.byId(e.NEWS, body.id);
  assert.ok(row.body.endsWith(`Xem [trang hãng](${to}), [trang con](${from}/2) và [bản khác](${from}?b=1).`), row.body.slice(-120));
  assert.deepEqual(row.sources.map((s) => s.url), [to, 'https://b.vn/x']);
  assert.ok(row.edited_at);
  assert.equal((await swap({ from, to })).status, 200); // sent again because the first answer was lost
  assert.equal((await swap({ from: 'https://a.vn/khong-co', to: 'https://c.vn/1' })).status, 404);
  for (const bad of [{ from, to: 'javascript:alert(1)' }, { from, to: 'http://a.vn/x' }, { from: '', to }, { from, to: 'https://a.vn/x) [y](https://c.vn' }, { from }, null, 'x']) assert.equal((await swap(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await swap({ from, to }, 'khong-co')).status, 404);
});

test('the assistant reads where the readers came from', async () => {
  const e = make(), { body } = await send(e, article());
  await store.countView(e.NEWS, body.slug, 'facebook');
  assert.deepEqual((await list(e))[0].ways, { facebook: 1 });
});
