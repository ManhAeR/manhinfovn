// Files uploaded in /admin (src/files.js): kept in KV, served at /tep/<name>. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { DEFAULT } from '../src/content.js';
import { env } from './fixtures/fake-env.mjs';

const LOCAL = 'http://127.0.0.1:8787', SITE = 'https://manh.info.vn';
const ctx = { waitUntil() {} };
const DEV = { ADMIN_DEV_EMAIL: 'dev@local' };
const call = (e, path, init = {}, base = LOCAL) => worker.fetch(new Request(base + path, init), e, ctx);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), PDF = new TextEncoder().encode('%PDF-1.7 x'), ZIP = new Uint8Array([0x50, 0x4b, 3, 4, 9, 9]);
const up = (e, name, body, { origin = LOCAL, base = LOCAL } = {}) => call(e, '/api/admin/files?name=' + encodeURIComponent(name), { method: 'POST', body, headers: { Origin: origin } }, base);

test('an uploaded file gets a safe address, is listed, and anyone can open it', async () => {
  const e = env({}, DEV);
  const res = await up(e, 'Mẫu Báo cáo tháng (đẹp).XLSX', ZIP);
  assert.equal(res.status, 200);
  const f = await res.json();
  assert.match(f.href, /^\/tep\/mau-bao-cao-thang-dep-[0-9a-f]{8}\.xlsx$/);
  assert.equal(f.size, 6);
  assert.deepEqual((await (await call(e, '/api/admin/files')).json()).items.map((x) => [x.href, x.name]), [[f.href, 'Mẫu Báo cáo tháng (đẹp).XLSX']]);
  const got = await call(e, f.href, {}, SITE);
  assert.equal(got.status, 200);
  assert.deepEqual(new Uint8Array(await got.arrayBuffer()), ZIP);
  assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
  assert.match(got.headers.get('content-security-policy'), /default-src 'none'.*sandbox/);
  assert.match(got.headers.get('content-disposition'), /^attachment; filename\*=UTF-8''M%E1%BA%ABu/);
  assert.ok(!/[()]/.test(got.headers.get('content-disposition')));
  const again = await (await up(e, 'Mẫu Báo cáo tháng (đẹp).XLSX', ZIP)).json();
  assert.equal(again.href, f.href, 'the same file twice is one file');
});

test('a picture is shown, not downloaded', async () => {
  const e = env({}, DEV);
  const { href } = await (await up(e, 'ảnh.jpeg', JPG)).json();
  assert.match(href, /^\/tep\/anh-[0-9a-f]{8}\.jpg$/);
  const got = await call(e, href, {}, SITE);
  assert.equal(got.headers.get('content-type'), 'image/jpeg');
  assert.match(got.headers.get('content-disposition'), /^inline/);
  const head = await call(e, href, { method: 'HEAD' }, SITE);
  assert.equal(head.status, 200); assert.equal((await head.arrayBuffer()).byteLength, 0);
});

test('refused: strangers, another site, kinds not allowed, a name that lies about the content, too big, empty', async () => {
  const e = env({}, DEV);
  assert.equal((await up(e, 'a.pdf', PDF, { base: SITE, origin: SITE })).status, 403);
  assert.equal((await call(e, '/api/admin/files', {}, SITE)).status, 403);
  assert.equal((await up(e, 'a.pdf', PDF, { origin: 'https://evil.vn' })).status, 403);
  for (const [name, body] of [['a.html', '<script>'], ['a.svg', '<svg/>'], ['a.exe', 'MZ'], ['a.xlsm', ZIP], ['a', PDF], ['a.jpg', PDF], ['a.pdf', '<html>'], ['a.xlsx', PDF], ['a.pdf', '']]) assert.equal((await up(e, name, body)).status, 400, name);
  assert.equal((await up(e, 'to.pdf', new Uint8Array(10 * 1024 * 1024 + 1).fill(37))).status, 413);
  assert.equal(e.writes, 0);
});

test('addresses that are no uploaded file are the 404 page', async () => {
  const e = env();
  for (const p of ['/tep/', '/tep/khong-co-12345678.pdf', '/tep/../content', '/tep/content']) assert.equal((await call(e, p, {}, SITE)).status, 404, p);
});

test('a file in use cannot be deleted; one out of use can', async () => {
  const e = env({}, DEV);
  const { href } = await (await up(e, 'a.jpg', JPG)).json();
  const data = structuredClone(DEFAULT); data.pages['du-an'].meta.image = href;
  const put = (body) => call(e, '/api/admin/content', { method: 'PUT', body: JSON.stringify(body), headers: { Origin: LOCAL } });
  assert.equal((await put({ version: 'default', data })).status, 200);
  const del = (origin = LOCAL) => call(e, '/api/admin/files/' + href.slice(5), { method: 'DELETE', headers: { Origin: origin } });
  assert.equal((await del()).status, 409);
  const { version } = await (await call(e, '/api/admin/content')).json();
  await put({ version, data: DEFAULT });
  assert.equal((await del('https://evil.vn')).status, 403);
  assert.equal((await del()).status, 200);
  assert.equal((await call(e, href, {}, SITE)).status, 404);
});

test('a save that names a file never uploaded is refused, in pictures and in templates', async () => {
  const e = env({}, DEV);
  const data = structuredClone(DEFAULT);
  data.pages['gioi-thieu'].blocks[0].avatar = '/tep/anh-12345678.jpg';
  const res = await call(e, '/api/admin/content', { method: 'PUT', body: JSON.stringify({ version: 'default', data }), headers: { Origin: LOCAL } });
  assert.equal(res.status, 400);
  assert.deepEqual((await res.json()).problems.map((p) => p.path), ['pages.gioi-thieu.blocks.0.avatar']);
  const { href } = await (await up(e, 'mau.docx', ZIP)).json();
  const d2 = structuredClone(DEFAULT);
  const find = (bs) => bs.map((b) => (b.type === 'resources' ? b : b.blocks && find(b.blocks))).find(Boolean);
  find(Object.values(d2.pages).flatMap((p) => p.blocks || [])).items[0].file = href;
  assert.equal((await call(e, '/api/admin/content', { method: 'PUT', body: JSON.stringify({ version: 'default', data: d2 }), headers: { Origin: LOCAL } })).status, 200);
});
