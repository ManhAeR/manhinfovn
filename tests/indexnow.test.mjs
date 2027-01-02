// Each article is told to the search engines of IndexNow the minute it shows. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { announce, KEY } from '../src/indexnow.js';
import * as store from '../src/news/store.js';
import { fakeD1 } from './fixtures/fake-d1.mjs';
import { article } from './fixtures/news.mjs';

const MIN = 60e3, NOW = Date.parse('2027-01-05T10:00:00Z'), iso = (t) => new Date(t).toISOString();

test('once, in the minute it shows: planned ones at their time, drafts and removed ones never', async () => {
  const NEWS = fakeD1(), sent = [];
  globalThis.fetch = async (url, init) => { sent.push([String(url), JSON.parse(init.body)]); return new Response('', { status: 202 }); };
  const made = async (title, at, status) => { const a = await store.create(NEWS, article({ title }), { ai: 1, publish: true, at: iso(at), now: iso(NOW - 60 * MIN) }); if (status) await store.setStatus(NEWS, a.id, status, { now: iso(NOW) }); return a; };
  await made('Bài vừa lên web', NOW - 20e3); await made('Bài hẹn đúng giờ này', NOW); await made('Bài hẹn giờ sau', NOW + 60 * MIN); await made('Bài đã gỡ xuống', NOW - 10e3, 'removed');
  for (let t = NOW - 2 * MIN; t <= NOW + 2 * MIN; t += MIN) await announce({ NEWS }, t);
  assert.equal(sent.length, 1);
  const [url, body] = sent[0];
  assert.equal(url, 'https://api.indexnow.org/indexnow');
  assert.deepEqual(body, { host: 'manh.info.vn', key: KEY, urlList: ['https://manh.info.vn/tin/bai-hen-dung-gio-nay', 'https://manh.info.vn/tin/bai-vua-len-web'] });
});

test('the key is where the engines look for it', () => {
  const file = new URL('../public/' + KEY + '.txt', import.meta.url);
  assert.match(KEY, /^[0-9a-f]{32}$/);
  assert.ok(existsSync(file));
  assert.equal(readFileSync(file, 'utf8').trim(), KEY);
});

test('refused by one engine: the next is asked, and the first yes is enough', async () => {
  const NEWS = fakeD1(), asked = [], said = [], log = console.error;
  await store.create(NEWS, article(), { publish: true, now: iso(NOW) });
  globalThis.fetch = async (url) => { asked.push(new URL(url).hostname); return new Response('{"errorCode":"Slow"}', { status: asked.length < 2 ? 429 : 200 }); };
  console.error = (...x) => said.push(x.join(' '));
  try { await announce({ NEWS }, NOW); } finally { console.error = log; }
  assert.deepEqual(asked, ['api.indexnow.org', 'www.bing.com']);
  assert.equal(said.length, 1);
  assert.match(said[0], /api\.indexnow\.org 429 .*Slow/, 'the reason is in the log');
});

test('an engine that does not answer is no harm', async () => {
  const NEWS = fakeD1();
  await store.create(NEWS, article(), { publish: true, now: iso(NOW) });
  globalThis.fetch = async () => { throw new Error('offline'); };
  await announce({ NEWS }, NOW);
  globalThis.fetch = async () => new Response('', { status: 429 });
  await announce({ NEWS }, NOW);
});
