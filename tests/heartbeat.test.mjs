// The watch over the owner's machine: POST /api/nhip every minute, a message on Telegram when it goes quiet. Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { watch } from '../src/heartbeat.js';
import { env } from './fixtures/fake-env.mjs';
import { fakeD1, brokenD1 } from './fixtures/fake-d1.mjs';

const KEY = 'khoa-dang-bai-dai-hon-32-ky-tu-00001', GROUP = '-1001', OWNER = '2', MIN = 60e3;
let sent, refuse;
beforeEach(() => {
  sent = []; refuse = new Set();
  globalThis.fetch = async (url, init) => {
    assert.ok(String(url).startsWith('https://api.telegram.org/'));
    const m = JSON.parse(init.body);
    if (refuse.has(m.chat_id)) return new Response('{"ok":false,"error_code":400,"description":"chat not found"}');
    sent.push(m);
    return new Response('{"ok":true}');
  };
});
const make = (extra = {}) => env({}, { NEWS: fakeD1(), NEWS_PUBLISH_TOKEN: KEY, TELEGRAM_BOT_TOKEN: '1:a', TELEGRAM_CHAT_ID: OWNER, ...extra });
const beat = async (e, body = { off: false, chat: GROUP }, key = KEY, method = 'POST') => {
  const res = await worker.fetch(new Request('https://manh.info.vn/api/nhip', { method, headers: { Authorization: 'Bearer ' + key }, ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) }), e, {});
  return { status: res.status, body: await res.json() };
};

test('the first signal greets the group once; the next ones are quiet', async () => {
  const e = make();
  assert.deepEqual(await beat(e), { status: 200, body: { ok: true, group: true } });
  assert.deepEqual(sent.map((m) => m.chat_id), [GROUP]);
  await beat(e);
  assert.equal(sent.length, 1);
});

test('quiet for five minutes: told once, and again only after a new signal', async () => {
  const e = make(), now = Date.now();
  await beat(e); sent = [];
  await watch(e, now + 4 * MIN);
  assert.equal(sent.length, 0);
  await watch(e, now + 6 * MIN);
  await watch(e, now + 7 * MIN);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].chat_id, GROUP);
  assert.match(sent[0].text, /MẤT KẾT NỐI/);
  const vn = new Date(now + 7 * 3600e3).toISOString();
  assert.ok(sent[0].text.includes(vn.slice(11, 16)), 'the time in Viet Nam of the last signal');
  await beat(e);
  await watch(e, Date.now() + 6 * MIN);
  assert.equal(sent.length, 2);
});

test('closed by the owner: no message', async () => {
  const e = make();
  await beat(e); sent = [];
  await beat(e, { off: true, chat: GROUP });
  await watch(e, Date.now() + 60 * MIN);
  assert.equal(sent.length, 0);
});

test('the bot is not in the group: the owner is told instead, and the assistant knows', async () => {
  const e = make(); refuse.add(GROUP);
  assert.equal((await beat(e)).body.group, false);
  await watch(e, Date.now() + 6 * MIN);
  assert.deepEqual(sent.map((m) => m.chat_id), [OWNER]);
  refuse.clear(); // added to the group later
  assert.equal((await beat(e)).body.group, true);
});

test('Telegram refuses the message: tried again at the next minute', async () => {
  const e = make(), now = Date.now();
  await beat(e); sent = [];
  refuse.add(GROUP).add(OWNER);
  await watch(e, now + 6 * MIN);
  refuse.clear();
  await watch(e, now + 7 * MIN);
  assert.equal(sent.length, 1);
});

test('no key or a wrong one, a wrong method, a wrong body: refused', async () => {
  const e = make();
  assert.equal((await beat(e, {}, 'sai')).status, 401);
  assert.equal((await beat(make({ NEWS_PUBLISH_TOKEN: undefined }), {})).status, 401);
  assert.equal((await beat(make({ NEWS_TOKEN: 'khoa-gui-ban-nhap-dai-hon-32-ky-tu-01' }), { off: true }, 'khoa-gui-ban-nhap-dai-hon-32-ky-tu-01')).status, 401, 'the key for drafts cannot stop the watch');
  assert.equal((await beat(e, {}, KEY, 'GET')).status, 405);
  for (const body of ['x', 'null', { chat: 'abc' }, { chat: 5 }]) assert.equal((await beat(e, body)).status, 400);
  assert.equal((await beat(make({ NEWS: brokenD1 }))).status, 503);
  assert.equal(sent.length, 0);
});

test('the scheduled run watches, and a database that is down does not throw', async () => {
  const e = make(), waits = [], ctx = { waitUntil: (p) => waits.push(p) };
  await worker.scheduled({ scheduledTime: Date.now() + 9 * MIN }, e, ctx);
  await beat(e); sent = [];
  await worker.scheduled({ scheduledTime: Date.now() + 9 * MIN }, e, ctx);
  await worker.scheduled({ scheduledTime: Date.now() }, make({ NEWS: brokenD1 }), ctx);
  await Promise.all(waits);
  assert.equal(sent.length, 1);
});
