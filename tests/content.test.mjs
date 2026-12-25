// Safe text helpers (src/render/util.js) and content loading with fallback (src/content.js). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, rich, safeHref, jsonScript } from '../src/render/util.js';
import { loadContent, isContent, DEFAULT } from '../src/content.js';

test('esc and rich never let markup through', () => {
  assert.equal(esc(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  assert.equal(rich('Làm **web** <b>\ntiếp'), 'Làm <strong>web</strong> &lt;b&gt;<br>tiếp');
  assert.equal(rich('**a', {}), '**a');
  assert.equal(rich('**x**', { strong: 'font-bold' }), '<strong class="font-bold">x</strong>');
});

test('safeHref keeps site links, mail, https and #, drops the rest', () => {
  for (const ok of ['https://manh.info.vn/#du-an', 'mailto:contact@manh.info.vn', '/tools/pdf-pro/', '#top']) assert.equal(safeHref(ok), ok);
  for (const bad of ['javascript:alert(1)', '//evil.com', 'http://x', ' JavaScript:1', 'data:text/html,1', '/\\evil.com']) assert.equal(safeHref(bad), '#');
});

test('jsonScript cannot close its own tag', () => {
  const s = jsonScript('site-data', { t: '</script><!-- \u2028 &' });
  assert.equal(s.match(/<\/script>/g).length, 1);
  assert.ok(!s.includes('<!--') && !s.includes('\u2028'));
  assert.deepEqual(JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/g, '')), { t: '</script><!-- \u2028 &' });
});

test('loadContent falls back to default.json', async () => {
  assert.equal(await loadContent({}), DEFAULT);
  // nothing read at all: the default text, but no bank account (the saved one may be another)
  const down = await loadContent({ CONTENT: { get: async () => { throw new Error('kv down'); } } });
  assert.equal(down.site.coffee, null);
  assert.equal(down.pages, DEFAULT.pages);
  assert.ok(DEFAULT.site.coffee.account);
  const broken = await loadContent({ CONTENT: { get: async () => ({ data: { site: {} } }) } }); // a saved copy that cannot be used: same
  assert.equal(broken.site.coffee, null);
  assert.equal(broken.pages, DEFAULT.pages);
  assert.equal(await loadContent({ CONTENT: { get: async () => null } }), DEFAULT);
  const good = structuredClone(DEFAULT);
  assert.equal(await loadContent({ CONTENT: { get: async () => ({ version: 3, data: good }) } }), good);
});

test('content saved before the tool pages had titles still loads, with their default titles', async () => {
  const old = structuredClone(DEFAULT); delete old.pages['update-qlvb']; old.pages.home.meta.title = 'Đã sửa';
  const got = await loadContent({ CONTENT: { get: async () => ({ version: 3, data: old }) } });
  assert.equal(got.pages.home.meta.title, 'Đã sửa');
  assert.ok(got.pages['update-qlvb'].meta.title);
  assert.deepEqual(got.pages['update-qlvb'], DEFAULT.pages['update-qlvb']);
});

test('isContent rejects missing pages and non-array blocks', () => {
  assert.ok(isContent(DEFAULT));
  const d = structuredClone(DEFAULT); delete d.pages['du-an']; assert.ok(!isContent(d));
  const e = structuredClone(DEFAULT); e.pages['du-an'].blocks = {}; assert.ok(!isContent(e));
  const f = structuredClone(DEFAULT); f.site.tools = null; assert.ok(!isContent(f));
  assert.ok(!isContent(null) && !isContent('x'));
});
