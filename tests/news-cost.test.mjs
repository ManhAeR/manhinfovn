// What a visit of the news costs. The free plan of D1 stops for the day at 5 million rows read, and a list read whole at every visit
// gets there by itself once there are enough articles. KV holds 1 GB. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import * as store from '../src/news/store.js';
import { env } from './fixtures/fake-env.mjs';
import { fakeD1 } from './fixtures/fake-d1.mjs';
import { article } from './fixtures/news.mjs';

const TOKEN = 'khoa-thu-nghiem-dai-hon-32-ky-tu-0001', LOCAL = 'http://127.0.0.1:8787', SITE = 'https://manh.info.vn';
// a site with n articles; asked: every query sent to the database since
async function site(n) {
  const db = fakeD1(), asked = [];
  for (let i = 1; i <= n; i++) {
    const { id } = await store.create(db, article({ title: `Bài tính lượt đọc số ${i}`, tags: ['Windows 11'] }), { ai: true });
    await store.setStatus(db, id, 'published', { now: new Date(Date.now() - i * 3600e3).toISOString() });
  }
  return { ...env({}, { NEWS: { prepare: (sql) => { asked.push(sql); return db.prepare(sql); } }, NEWS_PUBLISH_TOKEN: TOKEN, ADMIN_DEV_EMAIL: 'dev@local' }), db, asked };
}
const get = async (e, path, init, base = SITE) => { const res = await worker.fetch(new Request(base + path, init), e, { waitUntil() {} }); return { status: res.status, html: await res.text() }; };
const WHOLE = /COUNT\(|LIMIT 40000/i; // the queries that go through every article

test('a visit does not go through every article: the totals, the search list and the sitemap are kept for a while', async () => {
  const e = await site(23);
  for (const path of ['/', '/tin/?tim=bai', '/sitemap.xml']) await get(e, path);
  for (const path of ['/', '/tin/', '/tin/?trang=2', '/tin/?chu-de=windows-office', '/tin/bai-tinh-luot-doc-so-3', '/rss.xml', '/sitemap.xml']) {
    e.asked.length = 0;
    assert.equal((await get(e, path)).status, 200, path);
    assert.deepEqual(e.asked.filter((sql) => WHOLE.test(sql)), [], path);
  }
  for (const path of ['/tin/?tim=luot', '/tin/?the=Windows+11', '/tin/?tim=bai&chu-de=windows-office&trang=2']) {
    e.asked.length = 0;
    assert.equal((await get(e, path)).status, 200, path);
    assert.deepEqual(e.asked, [], path);
  }
  assert.ok(Object.keys(e.ttl).filter((k) => k.startsWith('news:')).every((k) => e.ttl[k] >= 60 && e.ttl[k] <= 3600), 'what is kept goes away by itself');
});

test('every list is found by an index, never by reading and sorting the whole table', async () => {
  const e = await site(3);
  for (const path of ['/', '/tin/', '/tin/?trang=1&chu-de=ai', '/tin/bai-tinh-luot-doc-so-2', '/rss.xml']) await get(e, path);
  await get(e, '/api/tin', { headers: { Authorization: 'Bearer ' + TOKEN } });
  await store.aiBetween(e.NEWS, '2027-01-01', '2027-01-02');
  for (const sql of new Set(e.asked.filter((s) => /FROM articles/.test(s) && !/GROUP BY|views > 0/.test(s)))) {
    const plan = (await e.db.prepare('EXPLAIN QUERY PLAN ' + sql).all()).results.map((x) => x.detail).join('; ');
    assert.doesNotMatch(plan, /SCAN articles(?! USING)|TEMP B-TREE/, sql + ' → ' + plan);
  }
  const category = e.asked.find((s) => /category = \?/.test(s));
  assert.match((await e.db.prepare('EXPLAIN QUERY PLAN ' + category).all()).results[0].detail, /category=\?/, 'a category with few articles does not go through the others');
});

test('KV down: the lists are read from the database instead', async () => {
  const e = await site(3), no = async () => { throw new Error('kv down'); };
  e.CONTENT = { get: no, put: no, delete: no };
  for (const path of ['/', '/tin/', '/tin/?tim=luot', '/sitemap.xml']) assert.ok((await get(e, path)).html.includes('bai-tinh-luot-doc-so-1'), path);
});

test('an article taken down, or given another title, leaves the kept lists at once', async () => {
  const e = await site(4), path = '/tin/?tim=luot';
  for (let i = 1; i <= 4; i++) await store.countView(e.NEWS, 'bai-tinh-luot-doc-so-' + i);
  const admin = (p, body) => get(e, '/api/admin/tin' + p, { method: 'PUT', headers: { Origin: LOCAL }, body: JSON.stringify(body) }, LOCAL);
  for (const p of ['/', path, '/sitemap.xml']) assert.ok((await get(e, p)).html.includes('bai-tinh-luot-doc-so-1'), p);
  const one = await store.bySlug(e.NEWS, 'bai-tinh-luot-doc-so-1'), two = await store.bySlug(e.NEWS, 'bai-tinh-luot-doc-so-2');
  assert.equal((await admin(`/${one.id}/status`, { status: 'removed' })).status, 200);
  assert.equal((await admin('/' + two.id, { ...article({ title: 'Một tiêu đề khác hẳn' }), updated_at: two.updated_at })).status, 200);
  for (const p of ['/', path, '/sitemap.xml']) assert.ok(!(await get(e, p)).html.includes('bai-tinh-luot-doc-so-1'), p);
  assert.ok((await get(e, '/tin/?tim=khac+han')).html.includes('Một tiêu đề khác hẳn'));
});

test('a new article shows at once, and a total counted before it never hides a page', async () => {
  const e = await site(10);
  assert.ok(!(await get(e, '/tin/')).html.includes('tin-pager'));
  await store.create(e.NEWS, article({ title: 'Bài vừa lên web' }), { publish: true });
  assert.ok((await get(e, '/')).html.includes('Bài vừa lên web'));
  assert.match((await get(e, '/tin/?trang=2')).html, /tin-pager[^]*trang=2" aria-current="page"/);
});

test('search engines are sent to the articles, not to every search, tag and page number', () => {
  const rules = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => l.startsWith('Disallow: ')).map((l) => new RegExp('^' + l.slice(10).replace(/[.?+]/g, '\\$&').replace(/\*/g, '.*')));
  const closed = (path) => rules.some((r) => r.test(path));
  for (const path of ['/tin/?tim=a', '/tin/?the=Windows+11', '/tin/?trang=3', '/tin/?chu-de=ai&trang=2', '/tin/?the=a&trang=2']) assert.ok(closed(path), path);
  for (const path of ['/', '/tin/', '/tin/bai-viet', '/tin/thu-thuat', '/tin/?chu-de=ai', '/tin/anh/a.jpg', '/rss.xml']) assert.ok(!closed(path), path);
});

test('the picture of an article is served while it is on the web, not before, not after; it does not stay in KV for ever', async () => {
  globalThis.fetch = async () => new Response('{"ok":true}');
  const e = await site(0), jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000)]).toString('base64');
  const send = async (over) => JSON.parse((await get(e, '/api/tin', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify({ ...article(over), cover: jpg }) })).html);
  const src = (i) => [{ title: 'Nguồn', url: 'https://a.vn/' + i }];
  const now = await send({ sources: src(1) }), later = await send({ title: 'Bài hẹn giờ có ảnh', sources: src(2), at: new Date(Date.now() + 3600e3).toISOString() });
  const pic = async (a) => (await get(e, `/tin/anh/${a.slug}.jpg`)).status;
  assert.deepEqual([await pic(now), await pic(later)], [200, 404]);
  await store.setStatus(e.NEWS, now.id, 'removed');
  assert.equal(await pic(now), 404);
  const days = e.ttl['cover:' + now.slug] / 86400;
  assert.ok(days >= 30 && days * 30 * 200 * 1024 <= 1e9, 'thirty a day at the biggest size still fit in 1 GB');
});
