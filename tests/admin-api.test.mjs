// /admin and /api/admin/content (src/admin/api.js): who gets in, reading, saving, history, Telegram. Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { DEFAULT } from '../src/content.js';
import { _resetKeys } from '../src/admin/access.js';
import { env } from './fixtures/fake-env.mjs';
import { ACCESS_ENV, CERTS_URL, pair, jwt } from './fixtures/access-token.mjs';

const KEY = await pair('k1');
const LOCAL = 'http://127.0.0.1:8787', SITE = 'https://manh.info.vn';
const DEV = { ADMIN_DEV_EMAIL: 'dev@local' };
let telegram, waits;
beforeEach(() => {
  _resetKeys(); telegram = []; waits = [];
  globalThis.fetch = async (url, init) => {
    if (String(url) === CERTS_URL) return new Response(JSON.stringify({ keys: [KEY.jwk] }));
    if (String(url).startsWith('https://api.telegram.org/')) { telegram.push(JSON.parse(init.body).text); return new Response('{"ok":true}'); }
    throw new Error('unexpected fetch ' + url);
  };
});
const ctx = { waitUntil: (p) => waits.push(p) };
const call = (e, path, init = {}, base = LOCAL) => worker.fetch(new Request(base + path, init), e, ctx);
const put = (e, body, { base = LOCAL, origin = base, headers = {} } = {}) =>
  call(e, '/api/admin/content', { method: 'PUT', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'Content-Type': 'application/json', Origin: origin, ...headers } }, base);
const changed = (f) => { const d = structuredClone(DEFAULT); f(d); return d; };

test('without a login: 403 everywhere, no admin HTML', async () => {
  for (const path of ['/admin', '/admin/', '/api/admin/content', '/admin/x', '/ADMIN/', '/admin%2Findex.html', '/Api/Admin/content', '/admin.html']) {
    const res = await call(env(), path, {}, SITE);
    assert.equal(res.status, 403, path);
    assert.ok(!(await res.text()).includes('admin-app'), path);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
});

test('logged in: the page and the content with its schema', async () => {
  const page = await call(env({}, DEV), '/admin');
  assert.equal(page.status, 200);
  assert.ok((await page.text()).includes('id="admin-app"'));
  assert.equal(page.headers.get('x-robots-tag'), 'noindex');
  const res = await call(env({}, DEV), '/api/admin/content');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const body = await res.json();
  assert.equal(body.version, 'default');
  assert.equal(body.savedAt, null);
  assert.deepEqual(body.data, DEFAULT);
  assert.ok(body.schema.blocks.projects && body.schema.site.coffee);
  assert.equal((await call(env({}, DEV), '/admin/khac')).status, 404);
});

test('a save goes live, keeps a history copy, and the next save needs the new version', async () => {
  const e = env({}, DEV);
  const res = await put(e, { version: 'default', data: changed((d) => { d.site.header.tagline = 'Dòng phụ mới'; }) });
  assert.equal(res.status, 200, await res.clone().text());
  const { version, savedAt } = await res.json();
  assert.ok(version && savedAt);
  const saved = JSON.parse(e.kv.get('content'));
  assert.equal(saved.version, version);
  assert.equal(saved.data.site.header.tagline, 'Dòng phụ mới');
  assert.deepEqual(JSON.parse(e.kv.get('history-index')), [savedAt]);
  assert.equal(JSON.parse(e.kv.get('history:' + savedAt)).email, 'dev@local');
  assert.equal(e.writes, 3);
  assert.ok((await (await call(e, '/home')).text()).includes('Dòng phụ mới'));
  assert.equal((await put(e, { version: 'default', data: DEFAULT })).status, 409);
  assert.equal(JSON.parse(e.kv.get('content')).version, version, 'the stale save wrote nothing');
  assert.equal((await put(e, { version, data: DEFAULT })).status, 200);
});

test('bad requests are refused before anything is written', async () => {
  const e = env({}, DEV);
  assert.equal((await put(e, { version: 'default', data: DEFAULT }, { origin: 'https://evil.com' })).status, 403);
  assert.equal((await call(e, '/api/admin/content', { method: 'PUT', body: '{}' })).status, 403, 'no Origin');
  assert.equal((await put(e, 'x'.repeat(600 * 1024))).status, 413);
  assert.equal((await put(e, '{not json')).status, 400);
  const res = await put(e, { version: 'default', data: changed((d) => { d.pages['gioi-thieu'].blocks[0].buttons[0].href = 'javascript:alert(1)'; }) });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).problems[0].path, 'pages.gioi-thieu.blocks.0.buttons.0.href');
  const missing = await put(e, { version: 'default', data: changed((d) => { d.site.tools[2].href = '/tools/khong-co/'; }) });
  assert.equal(missing.status, 400);
  assert.deepEqual((await missing.json()).problems.map((p) => p.path), ['site.tools.2.href']);
  assert.equal(e.writes, 0);
});

test('a frame path the site redirects is refused with the path to use', async () => {
  const e = env({}, DEV);
  const res = await put(e, { version: 'default', data: changed((d) => { d.site.tools[2].href = '/tools/pdf-pro'; }) });
  assert.equal(res.status, 400);
  const [p] = (await res.json()).problems;
  assert.equal(p.path, 'site.tools.2.href');
  assert.match(p.msg, /\/tools\/pdf-pro\//);
  assert.doesNotMatch(p.msg, /chưa có trên web/);
  assert.equal(e.writes, 0);
});

test('history keeps the 20 newest saves', async () => {
  const e = env({}, DEV);
  let version = 'default';
  for (let i = 0; i < 21; i++) {
    const res = await put(e, { version, data: changed((d) => { d.site.header.tagline = 'lần ' + i; }) });
    ({ version } = await res.json());
    await new Promise((r) => setTimeout(r, 2)); // savedAt is a timestamp: keep them apart
  }
  const index = JSON.parse(e.kv.get('history-index'));
  assert.equal(index.length, 20);
  assert.equal([...e.kv.keys()].filter((k) => k.startsWith('history:')).length, 20);
  assert.equal(JSON.parse(e.kv.get('history:' + index[0])).data.site.header.tagline, 'lần 20');
});

test('saving changes the updatedAt of the tools and home pages that changed', async () => {
  const e = env({}, DEV);
  await put(e, { version: 'default', data: changed((d) => { d.site.tools[1].name = 'Tải video mới'; d.pages['du-an'].meta.title = 'Dự án'; }) });
  const d = JSON.parse(e.kv.get('content')).data;
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  assert.equal(d.site.tools[1].updatedAt, today);
  assert.equal(d.site.tools[0].updatedAt, DEFAULT.site.tools[0].updatedAt);
  assert.equal(d.pages.home.updatedAt, today);
});

test('a real login sends Telegram, with old → new for the coffee account; Telegram failing does not fail the save', async () => {
  const e = env({}, { ...ACCESS_ENV, TELEGRAM_BOT_TOKEN: '123456:test-token', TELEGRAM_CHAT_ID: '42' });
  const headers = { 'Cf-Access-Jwt-Assertion': await jwt(KEY) };
  const res = await put(e, { version: 'default', data: changed((d) => { d.site.coffee.account = '0123456789'; }) }, { base: SITE, headers });
  assert.equal(res.status, 200);
  await Promise.all(waits);
  assert.equal(telegram.length, 1);
  assert.ok(telegram[0].includes('owner@example.com') && telegram[0].includes('0973032890 → 0123456789'), telegram[0]);
  globalThis.fetch = async (url) => { if (String(url) === CERTS_URL) return new Response(JSON.stringify({ keys: [KEY.jwk] })); throw new Error('Telegram down'); };
  const { version } = await res.json();
  assert.equal((await put(e, { version, data: DEFAULT }, { base: SITE, headers })).status, 200);
  await Promise.all(waits);
});

test('the local test login never sends Telegram', async () => {
  await put(env({}, { ...DEV, TELEGRAM_BOT_TOKEN: '123456:test-token', TELEGRAM_CHAT_ID: '42' }), { version: 'default', data: changed((d) => { d.site.coffee.price = 25000; }) });
  await Promise.all(waits);
  assert.equal(telegram.length, 0);
});
