// Tests for functions/api/contact.js. Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/contact.js';

const URL_ = 'https://manh.info.vn/api/contact';
const ENV = { RESEND_API_KEY: 're_test', CONTACT_TO: 'contact@manh.info.vn', CONTACT_FROM: 'Website <lienhe@manh.info.vn>' };
const good = { name: 'Nguyễn Văn An', contact: 'an@example.com', topic: 'Hợp tác', message: 'Xin chào' };
let calls, reply;
beforeEach(() => {
  calls = []; reply = () => new Response('{"id":"x"}', { status: 200 });
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return reply(String(url)); };
});
const post = (body, env = ENV, headers = { Origin: 'https://manh.info.vn' }) =>
  onRequestPost({ request: new Request(URL_, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), env });

test('sends one email through Resend with reply_to', async () => {
  const res = await post(good);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  const sent = JSON.parse(calls[0].init.body);
  assert.deepEqual(sent.to, ['contact@manh.info.vn']);
  assert.equal(sent.reply_to, 'an@example.com');
  assert.equal(sent.subject, '[manh.info.vn] Hợp tác — Nguyễn Văn An');
  assert.match(sent.text, /Xin chào[\s\S]*Liên hệ: an@example.com/);
});

test('phone number contact: no reply_to; newline in name cannot split the subject', async () => {
  await post({ ...good, name: 'A\r\nBcc: x@y.z', contact: '0912 345 678' });
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.reply_to, undefined);
  assert.ok(!/[\r\n]/.test(sent.subject));
});

test('rejects missing fields, too-long fields, bad JSON and other origins without sending', async () => {
  assert.equal((await post({ ...good, message: '  ' })).status, 400);
  assert.equal((await post({ ...good, message: 'x'.repeat(5001) })).status, 400);
  assert.equal((await post('{bad')).status, 400);
  assert.equal((await post('null')).status, 400);
  assert.equal((await post(good, ENV, { Origin: 'https://evil.example' })).status, 403);
  assert.equal(calls.length, 0);
});

test('honeypot: pretends success, sends nothing', async () => {
  const res = await post({ ...good, website: 'http://spam' });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 0);
});

test('not configured: 501 so the page falls back to the email app', async () => {
  assert.equal((await post(good, {})).status, 501);
  assert.equal((await post(good, { RESEND_API_KEY: 'k' })).status, 501);
});

test('Resend failure: 502 with a generic message (no provider details leaked)', async () => {
  reply = () => new Response('{"message":"API key is invalid"}', { status: 401 });
  const orig = console.error; console.error = () => {};
  const res = await post(good); console.error = orig;
  assert.equal(res.status, 502);
  assert.ok(!(await res.text()).includes('API key'));
});

test('Turnstile: blocks failed check, sends after passing check', async () => {
  const env = { ...ENV, TURNSTILE_SECRET_KEY: 'ts' };
  reply = (u) => new Response(u.includes('turnstile') ? '{"success":false}' : '{}', { status: 200 });
  assert.equal((await post({ ...good, token: 'bad' }, env)).status, 403);
  assert.equal(calls.length, 1);
  calls = []; reply = (u) => new Response(u.includes('turnstile') ? '{"success":true}' : '{}', { status: 200 });
  assert.equal((await post({ ...good, token: 'ok' }, env)).status, 200);
  assert.deepEqual(calls.map(c => new URL(c.url).hostname), ['challenges.cloudflare.com', 'api.resend.com']);
});

test('Telegram only: correct API URL, HTML escaped', async () => {
  reply = () => new Response('{"ok":true}', { status: 200 });
  const res = await post({ ...good, message: '<b>hi</b> & bye' }, { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '42' });
  assert.equal(res.status, 200);
  assert.equal(calls[0].url, 'https://api.telegram.org/bot123:abc/sendMessage');
  assert.match(JSON.parse(calls[0].init.body).text, /&lt;b&gt;hi&lt;\/b&gt; &amp; bye/);
});
