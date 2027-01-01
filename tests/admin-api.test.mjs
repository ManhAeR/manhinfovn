// /admin and /api/admin/content (src/admin/api.js): who gets in, reading, saving, history, Telegram. Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, { SaveLock } from '../src/index.js';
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
  for (const path of ['/admin', '/admin/', '/api/admin/content', '/api/admin/history', '/api/admin/draft', '/admin/xem-truoc/home', '/admin/x', '/ADMIN/', '/admin%2Findex.html', '/Api/Admin/content', '/admin.html']) {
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
  assert.deepEqual(JSON.parse(e.kv.get('history-index')), [{ savedAt, email: 'dev@local', note: '', changes: 1 }]);
  assert.equal(JSON.parse(e.kv.get('history:' + savedAt)).email, 'dev@local');
  assert.equal(e.writes, 3);
  assert.ok((await (await call(e, '/')).text()).includes('Dòng phụ mới'));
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
  assert.equal(JSON.parse(e.kv.get('history:' + index[0].savedAt)).data.site.header.tagline, 'lần 20');
});

test('a save keeps its note and change count; a note over 200 characters is refused', async () => {
  const e = env({}, DEV);
  const data = changed((d) => { d.site.header.tagline += '.'; d.site.header.brand += '!'; });
  assert.equal((await put(e, { version: 'default', data, note: 'a'.repeat(201) })).status, 400);
  assert.equal(e.writes, 0);
  const res = await put(e, { version: 'default', data, note: '  Sửa dòng phụ ' });
  assert.equal(res.status, 200);
  const { savedAt } = await res.json();
  assert.deepEqual(JSON.parse(e.kv.get('history-index'))[0], { savedAt, email: 'dev@local', note: 'Sửa dòng phụ', changes: 2 });
  assert.equal(JSON.parse(e.kv.get('history:' + savedAt)).note, 'Sửa dòng phụ');
});

test('an index written before notes (plain savedAt strings) still reads and keeps 20', async () => {
  const e = env({}, DEV);
  const old = Array.from({ length: 20 }, (_, i) => `2026-12-01T00:00:${String(i).padStart(2, '0')}.000Z`).reverse();
  e.kv.set('history-index', JSON.stringify(old));
  for (const k of old) e.kv.set('history:' + k, JSON.stringify({ savedAt: k, email: 'x', data: DEFAULT }));
  await put(e, { version: 'default', data: changed((d) => { d.site.header.tagline = 'mới'; }) });
  const index = JSON.parse(e.kv.get('history-index'));
  assert.equal(index.length, 20);
  assert.deepEqual(index[1], { savedAt: old[0] });
  assert.ok(!e.kv.has('history:' + old[19]), 'the oldest copy is deleted');
});

test('the history lists the saves, newest first, and gives back each copy', async () => {
  const e = env({}, DEV);
  let version = 'default';
  const times = [];
  for (const line of ['một', 'hai']) {
    const res = await put(e, { version, data: changed((d) => { d.site.header.tagline = line; }), note: 'lưu ' + line });
    const b = await res.json();
    version = b.version;
    times.push(b.savedAt);
    await new Promise((r) => setTimeout(r, 2));
  }
  const list = await call(e, '/api/admin/history');
  assert.equal(list.status, 200);
  assert.equal(list.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await list.json()).items.map((x) => [x.savedAt, x.note]), [[times[1], 'lưu hai'], [times[0], 'lưu một']]);
  const one = await call(e, '/api/admin/history/' + encodeURIComponent(times[0]));
  assert.equal(one.status, 200);
  const body = await one.json();
  assert.equal(body.data.site.header.tagline, 'một');
  assert.equal(body.note, 'lưu một');
  assert.equal((await call(e, '/api/admin/history/abc')).status, 404);
  assert.equal((await call(e, '/api/admin/history/' + encodeURIComponent('2020-01-01T00:00:00.000Z'))).status, 404);
  assert.equal((await call(e, '/api/admin/history', { method: 'POST' })).status, 405);
});

const putDraft = (e, body, origin = LOCAL) => call(e, '/api/admin/draft', { method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Origin: origin } });

test('preview: a draft is shown under /admin/xem-truoc/, never on the site', async () => {
  const e = env({}, DEV);
  const res = await putDraft(e, { data: changed((d) => { d.site.header.tagline = 'NHÁP-123'; d.pages['du-an'].meta.title = 'NHÁP-123 Dự án'; }) });
  assert.equal(res.status, 200, await res.clone().text());
  assert.ok((await res.json()).savedAt);
  for (const path of ['/admin/xem-truoc/', '/admin/xem-truoc/index.html', '/admin/xem-truoc/src/du-an.html', '/admin/xem-truoc/404.html']) {
    const page = await call(e, path);
    assert.equal(page.status, 200, path);
    assert.match(page.headers.get('content-type'), /text\/html/, path);
    assert.equal(page.headers.get('cache-control'), 'no-store', path);
    assert.equal(page.headers.get('x-robots-tag'), 'noindex', path);
    assert.ok((await page.text()).includes('NHÁP-123'), path);
  }
  assert.ok(!(await (await call(e, '/')).text()).includes('NHÁP-123'), 'the site is untouched');
  assert.equal(JSON.parse(e.kv.get('draft')).data.site.header.tagline, 'NHÁP-123');
  const css = await call(e, '/admin/xem-truoc/css/tailwind.css');
  assert.equal(css.status, 200);
  assert.equal(await css.text(), await (await call(e, '/css/tailwind.css')).text());
});

test('preview with no draft yet shows the content in use', async () => {
  const page = await call(env({}, DEV), '/admin/xem-truoc/');
  assert.equal(page.status, 200);
  assert.ok((await page.text()).includes(DEFAULT.site.header.tagline));
});

test('a draft is refused from another site, without content, or too big', async () => {
  const e = env({}, DEV);
  assert.equal((await putDraft(e, { data: DEFAULT }, 'https://evil.com')).status, 403);
  assert.equal((await putDraft(e, { data: {} })).status, 400);
  assert.equal((await call(e, '/api/admin/draft', { method: 'PUT', body: 'x'.repeat(600 * 1024), headers: { Origin: LOCAL } })).status, 413);
  assert.equal((await call(e, '/api/admin/draft')).status, 405);
  assert.equal(e.writes, 0);
});

test('saving changes the updatedAt of the tools and home pages that changed', async () => {
  const e = env({}, DEV);
  await put(e, { version: 'default', data: changed((d) => { d.site.tools[1].name = 'PDF mới'; d.pages['du-an'].meta.title = 'Dự án'; }) });
  const d = JSON.parse(e.kv.get('content')).data;
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  assert.equal(d.site.tools[1].updatedAt, today);
  assert.equal(d.site.tools[0].updatedAt, DEFAULT.site.tools[0].updatedAt);
  assert.equal(d.pages.home.updatedAt, today);
  assert.equal(d.pages['update-qlvb'].updatedAt, DEFAULT.pages['update-qlvb'].updatedAt);
});

test('a tool page, the guide or the document software whose words changed gets a date of its own; an old copy without the date keeps it', async () => {
  const e = env({}, DEV);
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const next = changed((d) => { d.pages['update-qlvb'].text.hero.title = 'Mới'; d.pages['pdf-pro'].meta.title = 'PDF mới'; });
  const { version, data } = await (await put(e, { version: 'default', data: next })).json();
  assert.equal(data.pages['update-qlvb'].updatedAt, today);
  assert.equal(data.pages['pdf-pro'].updatedAt, today);
  assert.ok(!data.pages.video.updatedAt);
  assert.equal(data.pages.home.updatedAt, DEFAULT.pages.home.updatedAt);
  const again = structuredClone(next); again.site.footer.owner = 'Mạnh';
  const second = await (await put(e, { version, data: again })).json();
  assert.equal(second.data.pages['update-qlvb'].updatedAt, today);
});

test('a real login sends Telegram, with old → new for the coffee account; Telegram failing does not fail the save', async () => {
  const e = env({}, { ...ACCESS_ENV, TELEGRAM_BOT_TOKEN: '123456:test-token', TELEGRAM_CHAT_ID: '42' });
  const headers = { 'Cf-Access-Jwt-Assertion': await jwt(KEY) };
  const res = await put(e, { version: 'default', data: changed((d) => { d.site.coffee.account = '0123456789'; }), note: 'Đổi tài khoản' }, { base: SITE, headers });
  assert.equal(res.status, 200);
  await Promise.all(waits);
  assert.equal(telegram.length, 1);
  assert.ok(telegram[0].includes('owner@example.com') && telegram[0].includes('0973032890 → 0123456789'), telegram[0]);
  assert.ok(telegram[0].includes('🗒️ Đổi tài khoản'), telegram[0]);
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

test('KV refuses a write: 503 with a message, and no history of a copy that never went live', async () => {
  const e = env({}, DEV), put0 = e.CONTENT.put;
  e.CONTENT.put = async (k, v) => { if (k === 'content' || k === 'draft') throw new Error('KV PUT failed: 429 Too Many Requests'); return put0(k, v); };
  const data = changed((d) => { d.site.header.tagline = 'Mới'; });
  const res = await put(e, { version: 'default', data });
  assert.equal(res.status, 503);
  assert.ok((await res.json()).error);
  assert.deepEqual([...e.kv.keys()], []);
  const draft = await call(e, '/api/admin/draft', { method: 'PUT', body: JSON.stringify({ data }), headers: { Origin: LOCAL } });
  assert.equal(draft.status, 503);
});

test('a history that cannot be written does not undo a save that is live', async () => {
  const e = env({}, DEV), put0 = e.CONTENT.put;
  e.CONTENT.put = async (k, v) => { if (k.startsWith('history')) throw new Error('KV PUT failed'); return put0(k, v); };
  const res = await put(e, { version: 'default', data: changed((d) => { d.site.header.tagline = 'Mới'; }) });
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(e.kv.get('content')).data.site.header.tagline, 'Mới');
});

test('a save answers with the copy that went live, dates included', async () => {
  const e = env({}, DEV);
  const body = await (await put(e, { version: 'default', data: changed((d) => { d.site.tools[0].desc = 'Mới'; }) })).json();
  assert.deepEqual(body.data, JSON.parse(e.kv.get('content')).data);
  assert.match(body.data.site.tools[0].updatedAt, /^\d{4}-\d\d-\d\d$/);
  assert.equal(JSON.parse(e.kv.get('history-index'))[0].changes, 1, 'the date stamp is not a change of the editor');
});

test('tokens with unknown keys do not fetch the key list each time', async () => {
  let n = 0;
  const f0 = globalThis.fetch;
  globalThis.fetch = async (...a) => { if (String(a[0]) === CERTS_URL) n++; return f0(...a); };
  const other = await pair('k-la');
  for (let i = 0; i < 5; i++) {
    const res = await call(env({}, ACCESS_ENV), '/api/admin/content', { headers: { 'Cf-Access-Jwt-Assertion': await jwt(other) } }, SITE);
    assert.equal(res.status, 403);
  }
  assert.ok(n <= 2, `${n} fetches`);
});

test('a tool that opens a page of this site in a new tab needs that page too', async () => {
  const e = env({}, DEV), tab = (href) => changed((d) => { Object.assign(d.site.tools[2], { open: 'tab', href }); });
  const res = await put(e, { version: 'default', data: tab('/tools/khong-co/') });
  assert.equal(res.status, 400);
  assert.deepEqual((await res.json()).problems.map((p) => p.path), ['site.tools.2.href']);
  assert.equal((await put(e, { version: 'default', data: tab('/tools/pdf-pro') })).status, 200, 'a tab may follow a redirect');
});

test('content saved before the tool pages had titles: the editor gets them all, and a tab opened before the update can still save', async () => {
  const old = changed((d) => { delete d.pages['pdf-pro']; });
  const e = env({}, DEV);
  await e.CONTENT.put('content', JSON.stringify({ version: 'v1', savedAt: '2026-12-20T00:00:00.000Z', data: old }));
  const got = await (await call(e, '/api/admin/content')).json();
  assert.equal(got.data.pages['pdf-pro'].meta.title, DEFAULT.pages['pdf-pro'].meta.title);
  const res = await put(e, { version: 'v1', data: old });
  assert.equal(res.status, 200);
  assert.ok((await res.json()).data.pages['pdf-pro']);
});

test('a history index that cannot be read, or is lost, is made again from the copies', async () => {
  const e = env({}, DEV), get0 = e.CONTENT.get;
  let version = 'default';
  const save = async (note) => { const res = await put(e, { version, data: changed((d) => { d.site.header.tagline = note; }), note }); ({ version } = await res.json()); await new Promise((r) => setTimeout(r, 2)); };
  await save('một'); await save('hai');
  const list = async () => (await (await call(e, '/api/admin/history')).json()).items.map((x) => x.note);
  e.CONTENT.get = async (k, t) => { if (k === 'history-index') throw new Error('KV GET failed'); return get0(k, t); };
  await save('ba');
  e.CONTENT.get = get0;
  assert.deepEqual(await list(), ['ba', 'hai', 'một']);
  e.kv.delete('history-index');
  assert.deepEqual(await list(), ['ba', 'hai', 'một']);
  // nothing answers: the save is still live, and the list is left as it was
  e.CONTENT.get = async (k, t) => { if (k === 'history-index') throw new Error('KV GET failed'); return get0(k, t); };
  e.CONTENT.list = async () => { throw new Error('KV LIST failed'); };
  await save('bốn');
  assert.equal(JSON.parse(e.kv.get('content')).data.site.header.tagline, 'bốn');
  assert.equal((await call(e, '/api/admin/history')).status, 503);
});

// a Durable Object namespace with one object, kept in memory; every answer takes a moment, as on Cloudflare
const lockEnv = (now = () => Date.now()) => {
  const kept = new Map(), state = { storage: { get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, v); } }, blockConcurrencyWhile: (f) => f() };
  const one = new SaveLock(state, {}, now);
  return { kept, SAVE_LOCK: { idFromName: (n) => n, get: () => ({ fetch: async (url, init) => one.fetch(new Request(url, init)) }) } };
};

test('the draft of the preview is kept beside the save lock, not in KV, whose few writes a day are for real saves', async () => {
  const lock = lockEnv(), e = env({}, { ...DEV, ...lock });
  const send = (word) => putDraft(e, { data: changed((d) => { d.site.header.tagline = word; }) });
  const shown = async () => (await call(e, '/admin/xem-truoc/')).text();
  assert.ok((await shown()).includes(DEFAULT.site.header.tagline), 'no draft yet: the content in use');
  assert.equal((await send('NHÁP-1')).status, 200);
  assert.equal((await send('NHÁP-2')).status, 200);
  assert.ok((await shown()).includes('NHÁP-2'));
  assert.deepEqual([e.writes, e.kv.has('draft')], [0, false]);
  const other = new SaveLock({ storage: { get: async (k) => lock.kept.get(k), put: async () => {} }, blockConcurrencyWhile: (f) => f() }, {});
  assert.ok((await (await other.fetch(new Request('https://lock/'))).text()).includes('NHÁP-2'), 'still there when the object starts again');
  e.SAVE_LOCK = { idFromName: (n) => n, get: () => ({ fetch: async () => { throw new Error('internal error'); } }) };
  assert.equal((await send('NHÁP-3')).status, 503);
  assert.ok((await shown()).includes(DEFAULT.site.header.tagline), 'the lock is down: the content in use');
});

test('two saves at the same moment: one goes live, the other is told to reload, and the history has the one', async () => {
  const lock = lockEnv(), e = env({}, { ...DEV, ...lock });
  for (let k = 0, version = 'default'; k < 5; k++) {
    const got = await Promise.all([1, 2, 3].map((i) => put(e, { version, data: changed((d) => { d.site.header.tagline = `Bản ${k}-${i}`; }) })));
    assert.deepEqual(got.map((x) => x.status).sort(), [200, 409, 409]);
    const won = await got.find((x) => x.status === 200).json(), live = JSON.parse(e.kv.get('content'));
    assert.equal(live.version, won.version);
    assert.deepEqual(live.data, won.data);
    assert.equal(JSON.parse(e.kv.get('history-index')).length, k + 1);
    version = won.version;
    await new Promise((ok) => setTimeout(ok, 2)); // savedAt names the history copy
  }
});

test('a save on top of a copy KV still shows although a newer one exists is refused', async () => {
  const e = env({}, { ...DEV, ...lockEnv() }), data = (t) => changed((d) => { d.site.header.tagline = t; });
  const first = await (await put(e, { version: 'default', data: data('Một') })).json(), old = e.kv.get('content');
  assert.equal((await put(e, { version: first.version, data: data('Hai') })).status, 200);
  e.kv.set('content', old); // another place in the world: KV has not caught up
  assert.equal((await put(e, { version: first.version, data: data('Ba') })).status, 409);
});

test('the lock never shuts the owner out: a refused KV write gives the turn back, and content put in KV by hand counts after two minutes', async () => {
  let t = 1e12;
  const e = env({}, { ...DEV, ...lockEnv(() => t) }), put0 = e.CONTENT.put, data = changed((d) => { d.site.header.tagline = 'Mới'; });
  e.CONTENT.put = async (k, v) => { if (k === 'content') throw new Error('KV PUT failed: 429'); return put0(k, v); };
  assert.equal((await put(e, { version: 'default', data })).status, 503);
  e.CONTENT.put = put0;
  assert.equal((await put(e, { version: 'default', data })).status, 200);
  e.kv.set('content', JSON.stringify({ version: 'tay', savedAt: null, data: DEFAULT }));
  assert.equal((await put(e, { version: 'tay', data })).status, 409);
  t += 121e3;
  assert.equal((await put(e, { version: 'tay', data })).status, 200);
});

test('the lock not answering: nothing is written, 503', async () => {
  const e = env({}, { ...DEV, SAVE_LOCK: { idFromName: (n) => n, get: () => ({ fetch: async () => { throw new Error('internal error'); } }) } });
  assert.equal((await put(e, { version: 'default', data: changed((d) => { d.site.header.tagline = 'Mới'; }) })).status, 503);
  assert.deepEqual([...e.kv.keys()], []);
});

test('the preview may use the camera as the site does: the admin page and the home page in its frame', async () => {
  const e = env({}, DEV);
  for (const path of ['/admin', '/admin/xem-truoc/']) assert.match((await call(e, path)).headers.get('permissions-policy') || '', /camera=\(self\)/, path);
});

test('a save cannot add parts no page reads; a part the content in use already has never blocks one', async () => {
  const { version, data } = await (await call(env({}, DEV), '/api/admin/content')).json();
  for (const [path, f] of [['la', (d) => { d.la = 1; }], ['site.la', (d) => { d.site.la = {}; }], ['pages.la', (d) => { d.pages.la = { meta: { title: 'Lạ' } }; }], ['pages.du-an.la', (d) => { d.pages['du-an'].la = 1; }]]) {
    const e = env({}, DEV), d = structuredClone(data); f(d);
    const res = await put(e, { version, data: d });
    assert.equal(res.status, 400, path);
    assert.deepEqual((await res.json()).problems.map((p) => p.path), [path]);
    const old = env({ content: { version: 'v1', savedAt: '2026-01-01T00:00:00.000Z', data: d } }, DEV), next = structuredClone(d); next.site.footer.owner = 'Khác';
    assert.equal((await put(old, { version: 'v1', data: next })).status, 200, path + ' already there');
  }
});
