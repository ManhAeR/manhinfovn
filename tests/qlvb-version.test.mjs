// The version of the document software is the one released on GitHub (src/qlvb-version.js), never typed into the content. Run: node --test tests/
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { DEFAULT } from '../src/content.js';
import { env } from './fixtures/fake-env.mjs';
import { thisYear } from '../src/qlvb-version.js';

const TOKEN = '{phien-ban-qlvb}';
// the file the software itself reads to find an update: a signed text in base64
const file = (o) => JSON.stringify({ noiDung: Buffer.from(JSON.stringify(o)).toString('base64'), chuKy: 'x' });
let asked, answer;
beforeEach(() => {
  asked = [];
  answer = () => new Response(file({ phanMem: 'quan-ly-van-ban-den', phienBan: '7.8.9', ghiChu: 'Bản 1.2.3 cũ' }));
  globalThis.fetch = async (url) => { asked.push(String(url)); return answer(); };
});
const get = async (path, e = env()) => (await worker.fetch(new Request('https://manh.info.vn' + path), e)).text();

test('every page that names the version shows the released one, the one its button downloads', async () => {
  for (const path of ['/src/du-an', '/src/nang-luc', '/src/hanh-trinh']) {
    const html = await get(path);
    assert.ok(html.includes('7.8.9'), path);
    assert.ok(!html.includes(TOKEN), path);
  }
  assert.ok(asked.every((u) => u === 'https://github.com/ManhAeR/cac-du-an-cua-toi/releases/download/qlvb-moi-nhat/phien-ban.json'));
  // the window "Xem chi tiết" reads its text from site-data
  const sd = JSON.parse((await get('/src/du-an')).match(/id="site-data">([\s\S]*?)<\/script>/)[1]);
  assert.match(sd.projects['quan-ly-van-ban-den'].badge, /7\.8\.9/);
});

test('a page without the version does not ask GitHub', async () => {
  await get('/');
  await get('/src/lien-he');
  assert.deepEqual(asked, []);
});

test('GitHub down or an answer without a version: plain words, never the token or foreign text', async () => {
  for (const bad of [() => { throw new Error('down'); }, () => new Response('x', { status: 500 }), () => new Response('<html>'), () => new Response('null'), () => new Response('{"noiDung":"%%%"}'), () => new Response(file({ phienBan: '<b>1</b>' }))]) {
    answer = bad;
    const html = await get('/src/du-an');
    assert.ok(html.includes('Phiên bản mới nhất'));
    assert.ok(!html.includes(TOKEN) && !html.includes('<b>1</b>'));
  }
});

test('the admin preview shows the version too', async () => {
  assert.ok((await (await worker.fetch(new Request('http://127.0.0.1:8787/admin/xem-truoc/src/du-an'), env({}, { ADMIN_DEV_EMAIL: 'dev@local' }), { waitUntil() {} })).text()).includes('7.8.9'));
});

test('no version typed by hand in the content; the static pages hold no token', () => {
  const qlvb = JSON.stringify(DEFAULT).match(/"[^"]*(?:[Pp]hiên bản|"v)\s*\d+\.\d+[^"]*"/g);
  assert.equal(qlvb, null);
  for (const f of ['du-an', 'nang-luc', 'hanh-trinh']) assert.ok(!readFileSync(new URL(`../public/src/${f}.html`, import.meta.url), 'utf8').includes(TOKEN), f);
});

test('the year after © follows the calendar of Viet Nam, never backwards', () => {
  const eve = Date.parse('2026-12-31T23:59:59+07:00'), html = '© 2026 <strong>MạnhNT</strong> · phát hành 2026 · © 2030';
  assert.equal(thisYear(html, eve), html);
  assert.equal(thisYear(html, eve + 1000), '© 2027 <strong>MạnhNT</strong> · phát hành 2026 · © 2030');
});
