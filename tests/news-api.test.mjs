// Articles coming in: /api/tin (the assistant's key, drafts only) and /api/admin/tin (the owner). Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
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
const make = (extra = {}) => env({}, { NEWS: fakeD1(), NEWS_TOKEN: TOKEN, TELEGRAM_BOT_TOKEN: '1:a', TELEGRAM_CHAT_ID: '2', ...extra });
const call = async (e, path, init = {}, base = 'https://manh.info.vn') => {
  const res = await worker.fetch(new Request(base + path, init), e, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return { res, status: res.status, body: await res.clone().json().catch(() => null) };
};
const send = (e, body, token = TOKEN) => call(e, '/api/tin', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const nth = (i) => article({ title: `Bài gửi tự động số ${i}`, sources: [{ title: 'Nguồn', url: `https://a.vn/${i}` }] });

test('the key sends a draft, nothing more: it is not on the web, and the owner is told', async () => {
  const e = make();
  const { status, body } = await send(e, { ...article(), status: 'published', published_at: '2026-01-01' });
  assert.equal(status, 201);
  assert.equal((await store.published(e.NEWS, {})).total, 0);
  const row = await store.byId(e.NEWS, body.id);
  assert.deepEqual([row.status, row.ai, row.published_at], ['draft', 1, null]);
  assert.equal(telegram.length, 1);
  assert.ok(telegram[0].includes(article().title) && telegram[0].includes('/admin'));
});

test('the key for articles approved on Telegram puts them on the web at once, under the same checks', async () => {
  const PUB = 'khoa-dang-bai-dai-hon-32-ky-tu-00001', e = make({ NEWS_PUBLISH_TOKEN: PUB });
  const { status, body } = await send(e, article(), PUB);
  assert.equal(status, 201);
  assert.equal(body.link, '/tin/' + body.slug);
  assert.equal((await call(e, body.link)).status, 200);
  const row = await store.byId(e.NEWS, body.id);
  assert.deepEqual([row.status, row.ai, row.published_at], ['published', 1, row.created_at]);
  assert.ok(telegram[0].includes('ĐÃ ĐĂNG') && telegram[0].includes('https://manh.info.vn' + body.link) && !telegram[0].includes('CHỜ DUYỆT'));
  assert.equal((await send(e, article(), PUB)).status, 409, 'the same source twice');
  assert.equal((await send(e, article({ sources: [] }), PUB)).status, 400);
  const draft = await send(e, nth(1));
  assert.deepEqual([draft.status, draft.body.link, (await store.byId(e.NEWS, draft.body.id)).status], [201, undefined, 'draft'], 'the other key still sends drafts only');
  for (let i = 2; i <= 4; i++) assert.equal((await send(e, nth(i), PUB)).status, 201);
  assert.equal((await send(e, nth(5), PUB)).status, 429);
  assert.equal((await call(e, '/api/admin/tin', { headers: { Authorization: 'Bearer ' + PUB } })).status, 403);
  assert.equal((await send(make(), article(), PUB)).status, 401, 'not set on the site: opens nothing');
});

test('no key, a wrong one, or none set on the site: refused before anything is read', async () => {
  const e = make();
  for (const h of [{}, { Authorization: 'Bearer sai' }, { Authorization: TOKEN }, { Authorization: 'Bearer ' }]) {
    assert.equal((await call(e, '/api/tin', { headers: h })).status, 401);
    assert.equal((await call(e, '/api/tin', { method: 'POST', headers: h, body: '{}' })).status, 401);
  }
  for (const NEWS_TOKEN of [undefined, '', 'ngan']) assert.equal((await send(make({ NEWS_TOKEN }), article(), NEWS_TOKEN || '')).status, 401, 'a missing or short key opens nothing');
});

test('the key reads what was written lately, and can change nothing', async () => {
  const e = make();
  await send(e, article());
  const { status, body, res } = await call(e, '/api/tin', { headers: { Authorization: 'Bearer ' + TOKEN } });
  assert.equal(status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual([body.items[0].title, body.items[0].status, body.items[0].sources], [article().title, 'draft', ['https://www.microsoft.com/vi-vn/']]);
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
  assert.equal((await send(e, 'x'.repeat(70000))).status, 413);
  for (let i = 1; i <= 5; i++) assert.equal((await send(e, nth(i))).status, 201);
  assert.equal((await send(e, nth(1))).status, 409);
  assert.equal((await send(e, nth(6))).status, 429);
});

test('two articles may share a page they both compared with, not their main source', async () => {
  const e = make(), shared = { title: 'Trang chung', url: 'https://c.vn/chung' }, from = (i, ...urls) => ({ ...nth(i), sources: urls });
  const one = { title: 'Tin một', url: 'https://a.vn/tin-1' }, two = { title: 'Tin hai', url: 'https://a.vn/tin-2' };
  assert.equal((await send(e, from(1, one, shared))).status, 201);
  assert.equal((await send(e, from(2, two, shared))).status, 201);
  assert.equal((await send(e, from(3, one, two))).status, 409);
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
  assert.equal((await admin(e, '')).body.aDay, 5, 'the list says how many the assistant may send a day');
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

test('the assistant sees a month of articles at five a day, the owner every one', async () => {
  const e = make(DEV), at = (i) => new Date(Date.UTC(2026, 0, 1) + i * 3600e3).toISOString();
  for (let i = 0; i < 1100; i++) await store.create(e.NEWS, nth(i), { ai: true, now: at(i) });
  const seen = (await call(e, '/api/tin', { headers: { Authorization: 'Bearer ' + TOKEN } })).body.items;
  assert.deepEqual([seen.length, seen[0].title, seen[0].sources], [150, nth(1099).title, ['https://a.vn/1099']]);
  const { items } = (await admin(e, '')).body;
  assert.deepEqual([items.length, items.at(-1).title, items[0].sources], [1100, nth(0).title, undefined], 'the list does not show the sources: they are not sent');
});
