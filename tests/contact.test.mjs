// Tests for the contact form in src/index.js (Worker). Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { DEFAULT } from '../src/content.js';

const URL_ = 'https://manh.info.vn/api/contact';
const ENV = { TELEGRAM_BOT_TOKEN: '123456789:AAtest-token_x', TELEGRAM_CHAT_ID: '42', ASSETS: { fetch: async () => new Response('asset') } };
const good = { name: 'Nguyễn Văn An', contact: 'an@example.com', topic: 'Hợp tác', message: '<b>hi</b> & bye', website: '' };
let calls, reply, logged;
beforeEach(() => {
  calls = []; logged = [];
  reply = () => new Response('{"ok":true}', { status: 200 });
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return reply(); };
  console.error = (...a) => logged.push(a.join(' '));
});
const post = (body, env = ENV, headers = { Origin: 'https://manh.info.vn' }) =>
  worker.fetch(new Request(URL_, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), env);

test('sends to the right Telegram URL as plain text', async () => {
  const res = await post(good);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.telegram.org/bot123456789:AAtest-token_x/sendMessage');
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.chat_id, '42');
  assert.match(sent.text, /<b>hi<\/b> & bye/);
  assert.equal(sent.parse_mode, undefined);
});

test('token pasted with spaces or a leading "bot" still works', async () => {
  await post(good, { ...ENV, TELEGRAM_BOT_TOKEN: ' bot123456789:AAtest-token_x\n' });
  assert.equal(calls[0].url, 'https://api.telegram.org/bot123456789:AAtest-token_x/sendMessage');
});

test('missing or malformed token: clear 500, logged, Telegram never called', async () => {
  for (const env of [{ ...ENV, TELEGRAM_BOT_TOKEN: undefined }, { ...ENV, TELEGRAM_BOT_TOKEN: 'abc' }, { ...ENV, TELEGRAM_CHAT_ID: '' }]) {
    const res = await post(good, env);
    assert.equal(res.status, 500);
    assert.match((await res.json()).error, /chưa được cấu hình/);
  }
  assert.equal(calls.length, 0);
  assert.equal(logged.length, 3);
});

test('the email in that answer is the one set in the admin page', async () => {
  const data = structuredClone(DEFAULT); data.site.footer.email = 'moi@example.com';
  const res = await post(good, { ...ENV, TELEGRAM_CHAT_ID: '', CONTENT: { get: async () => ({ data }) } });
  const { error } = await res.json();
  assert.ok(error.includes('moi@example.com') && !error.includes('contact@'), error);
});

test('Telegram error: 502 with the code only, details go to the log', async () => {
  reply = () => new Response('{"ok":false,"error_code":400,"description":"Bad Request: chat not found"}', { status: 400 });
  const res = await post(good);
  assert.equal(res.status, 502);
  const { error } = await res.json();
  assert.match(error, /lỗi 400/);
  assert.ok(!error.includes('chat not found'));
  assert.match(logged[0], /chat not found/);
});

test('rejects bad input and other origins; honeypot drops silently', async () => {
  assert.equal((await post({ ...good, message: '  ' })).status, 400);
  assert.equal((await post('{bad')).status, 400);
  assert.equal((await post('null')).status, 400);
  assert.equal((await post(good, ENV, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(good, ENV, {})).status, 403); // every browser sends Origin with this request
  assert.equal((await post({ ...good, website: 'spam' })).status, 200);
  assert.equal(calls.length, 0);
});

test('long message is cut to fit Telegram, even full of < & and emoji', async () => {
  for (const message of ['x'.repeat(10000), '<&>'.repeat(3000), '😀'.repeat(5000)]) {
    calls = [];
    await post({ ...good, name: 'n'.repeat(500), message });
    const { text } = JSON.parse(calls[0].init.body);
    assert.ok(text.length <= 4096, `${text.length} UTF-16 units, the way Telegram counts`);
    assert.ok(text.isWellFormed(), 'no half emoji at the cut');
  }
});

test('a line break in a one-line box cannot fake another line of the message', async () => {
  await post({ ...good, name: 'An\n📞 Liên hệ: 0911111111', contact: 'a@b.vn\r\n\u2028📌 Chủ đề: giả', topic: 'T\u0085x\u202E', message: 'dòng 1\ndòng 2' });
  const { text } = JSON.parse(calls[0].init.body), lines = text.split(/\r\n|[\n\r\u0085\u2028\u2029]/);
  assert.equal(lines.length, 8);
  assert.deepEqual(lines.slice(2, 5).map((l) => l.split(':')[0]), ['👤 Họ tên', '📞 Liên hệ', '📌 Chủ đề']);
  assert.ok(text.endsWith('dòng 1\ndòng 2') && !text.includes('\u202E'));
});

test('rate limit: over the limit gets 429, Telegram not called', async () => {
  const keys = [];
  const env = { ...ENV, CONTACT_LIMIT: { limit: async ({ key }) => { keys.push(key); return { success: false }; } } };
  const res = await post(good, env, { Origin: 'https://manh.info.vn', 'CF-Connecting-IP': '1.2.3.4' });
  assert.equal(res.status, 429);
  assert.deepEqual(keys, ['1.2.3.4']);
  assert.equal(calls.length, 0);
});

test('rate limit: only complete messages count, so a visitor who left a box empty can still send', async () => {
  let turns = 0;
  const env = { ...ENV, CONTACT_LIMIT: { limit: async () => ({ success: ++turns <= 3 }) } };
  for (let i = 0; i < 5; i++) assert.equal((await post({ ...good, message: '' }, env)).status, 400);
  assert.equal((await post('{bad', env)).status, 400);
  assert.equal(turns, 0);
  assert.equal((await post(good, env)).status, 200);
});

test('Telegram not answering: 502, not a hang', async () => {
  globalThis.fetch = async (url, init) => { assert.ok(init.signal, 'fetch has a timeout signal'); throw new DOMException('timed out', 'TimeoutError'); };
  assert.equal((await post(good)).status, 502);
});

test('other paths and GET go to static files', async () => {
  const res = await worker.fetch(new Request('https://manh.info.vn/index.html'), ENV);
  assert.equal(await res.text(), 'asset');
  assert.equal(calls.length, 0);
});

test('old Studio address redirects to /tools/studio-xu-ly-anh-pro/', async () => {
  for (const p of ['/studio-xu-ly-anh-pro', '/studio-xu-ly-anh-pro.html']) {
    const res = await worker.fetch(new Request('https://manh.info.vn' + p + '?x=1'), ENV);
    assert.equal(res.status, 301);
    assert.equal(res.headers.get('Location'), 'https://manh.info.vn/tools/studio-xu-ly-anh-pro/?x=1');
  }
});

test('pages in /src/ are served as is by their .html name, no redirect', async () => {
  const seen = [];
  const env = { ...ENV, ASSETS: { fetch: async (req) => { seen.push(new URL(req.url).pathname + new URL(req.url).search); return new Response('page'); } } };
  for (const p of ['/src/trang-chu.html', '/src/du-an.html', '/src/huong-dan-su-dung.html?a=1']) {
    const res = await worker.fetch(new Request('https://manh.info.vn' + p), env);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), 'page');
  }
  assert.deepEqual(seen, ['/src/trang-chu', '/src/du-an', '/src/huong-dan-su-dung?a=1']);
});

test('old guide address redirects to /src/huong-dan-su-dung', async () => {
  for (const p of ['/huong-dan-su-dung', '/huong-dan-su-dung.html']) {
    const res = await worker.fetch(new Request('https://manh.info.vn' + p + '?x=1'), ENV);
    assert.equal(res.status, 301);
    assert.equal(res.headers.get('Location'), 'https://manh.info.vn/src/huong-dan-su-dung?x=1');
  }
});

test('with TURNSTILE_SECRET set, a message needs a token Cloudflare accepts', async () => {
  const env = { ...ENV, TURNSTILE_SECRET: 'test-secret' };
  // no token: refused without asking anyone, nothing sent to Telegram
  let res = await post(good, env);
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
  // token rejected by Cloudflare
  reply = () => new Response('{"success":false}');
  res = await post({ ...good, token: 'bad' }, env, { Origin: 'https://manh.info.vn', 'CF-Connecting-IP': '1.2.3.4' });
  assert.equal(res.status, 403);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const form = new URLSearchParams(String(calls[0].init.body));
  assert.deepEqual([form.get('secret'), form.get('response'), form.get('remoteip')], ['test-secret', 'bad', '1.2.3.4']);
  // token accepted: checked, then sent
  calls = [];
  reply = () => new Response('{"success":true,"ok":true}');
  res = await post({ ...good, token: 'good' }, env);
  assert.equal(res.status, 200);
  assert.deepEqual(calls.map(c => new URL(c.url).host), ['challenges.cloudflare.com', 'api.telegram.org']);
  // Cloudflare unreachable: refused, not let through
  calls = [];
  globalThis.fetch = async () => { throw new TypeError('network down'); };
  res = await post({ ...good, token: 'good' }, env);
  assert.equal(res.status, 403);
});

test('an oversized body is refused before it is parsed, and Telegram is never called', async () => {
  const res = await post({ ...good, message: 'x'.repeat(70 * 1024) });
  assert.equal(res.status, 413);
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(calls.length, 0);
  assert.equal((await post({ ...good, message: 'x'.repeat(10000) })).status, 200); // long paste still goes through, cut to 3500
});
