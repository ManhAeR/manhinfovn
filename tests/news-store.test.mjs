// News articles: the check of what is sent in, the small Markdown, the store on D1. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkArticle } from '../src/news/validate.js';
import { markdown, readMinutes } from '../src/news/markdown.js';
import * as store from '../src/news/store.js';
import { fakeD1 } from './fixtures/fake-d1.mjs';
import { article } from './fixtures/news.mjs';

const paths = (over, opt) => checkArticle(article(over), opt).problems.map((p) => p.path);

test('a good article passes, trimmed, with only the known fields', () => {
  const { value, problems } = checkArticle({ ...article(), title: '  Một tiêu đề đủ dài  ', status: 'published', slug: 'x', ai: false });
  assert.deepEqual(problems, []);
  assert.equal(value.title, 'Một tiêu đề đủ dài');
  assert.deepEqual(Object.keys(value).sort(), ['body', 'category', 'sources', 'summary', 'tags', 'title']);
});

test('each wrong part is named', () => {
  assert.deepEqual(paths({ title: 'Ngắn' }), ['title']);
  assert.deepEqual(paths({ title: 'a'.repeat(151) }), ['title']);
  assert.deepEqual(paths({ summary: '' }), ['summary']);
  assert.deepEqual(paths({ body: 'quá ngắn' }), ['body']);
  assert.deepEqual(paths({ body: 'a'.repeat(20001) }), ['body']);
  assert.deepEqual(paths({ category: 'khong-co' }), ['category']);
  assert.deepEqual(paths({ category: 'constructor' }), ['category']);
  assert.deepEqual(paths({ tags: ['1', '2', '3', '4', '5', '6', '7'] }), ['tags']);
  assert.deepEqual(paths({ tags: 'x' }), ['tags']);
  assert.deepEqual(paths({ sources: [] }), ['sources']);
  assert.deepEqual(paths({ sources: [] }, { needSource: false }), [], 'an article the owner writes needs no source');
  for (const url of ['http://a.vn/', 'javascript:alert(1)', 'https://', '//a.vn', 'https://u:p@a.vn/', 5]) assert.deepEqual(paths({ sources: [{ title: 'a', url }] }), ['sources'], String(url));
  assert.deepEqual(paths({ sources: [{ title: '', url: 'https://a.vn/' }] }), ['sources']);
  const many = (n) => ({ sources: Array.from({ length: n }, (_, i) => ({ title: 'Nguồn', url: `https://a.vn/${i}` })) });
  assert.deepEqual([paths(many(3)), paths(many(4))], [[], ['sources']], 'three sources at most');
  for (const bad of [null, [], 'x', 5]) assert.equal(checkArticle(bad).problems.length > 0, true);
});

test('markdown: headings, lists, quote, code, bold and links; everything else is plain text', () => {
  const html = markdown('Mở đầu **đậm** và `mã`\n\n## Mục\n\n- một\n- hai\n\n1. a\n2. b\n\n> trích\n\n```\nx < 1\n```\n\n[Trang](https://a.vn/?a=1&b=2)');
  assert.equal(html.replace(/\s*\n\s*/g, ''), '<p>Mở đầu <strong>đậm</strong> và <code>mã</code></p><h2 id="muc-1">Mục</h2><ul><li>một</li><li>hai</li></ul><ol><li>a</li><li>b</li></ol><blockquote><p>trích</p></blockquote><pre><code>x &lt; 1</code></pre><p><a href="https://a.vn/?a=1&amp;b=2" target="_blank" rel="noopener nofollow">Trang</a></p>');
});

test('markdown: steps keep their number after a blank line, a command or a list inside', () => {
  const starts = (s) => [...markdown(s).matchAll(/<ol( start="\d+")?>/g)].map((m) => m[1] || '');
  assert.deepEqual(starts('1. Mở\n\n2. Chọn\n\n3. Lưu'), ['', ' start="2"', ' start="3"']);
  assert.deepEqual(starts('1. Mở\n```\ndir\n```\n2. Xem'), ['', ' start="2"']);
  assert.deepEqual(starts('1. Mở\n   - Bấm\n2) Xem\n3) Xong'), ['', ' start="2"']);
});

test('markdown: a link with brackets in its address, and an indented code block', () => {
  assert.ok(markdown('Xem [Telex](https://a.vn/Telex_(go)) nhé').includes('<a href="https://a.vn/Telex_(go)" target="_blank" rel="noopener nofollow">Telex</a> nhé'));
  assert.ok(markdown('(theo [A](https://a.vn/b))').includes('href="https://a.vn/b"'), 'the bracket around the link stays outside');
  const html = markdown('1. Chạy:\n   ```powershell\n   dir **x**\n   ```\n2. Xem');
  assert.ok(/<pre><code>\s*dir \*\*x\*\*\s*<\/code><\/pre>/.test(html) && !html.includes('`'), html);
});

test('markdown never lets HTML or a script link through', () => {
  const html = markdown('<img src=x onerror=alert(1)> <script>alert(1)</script>\n\n[a](javascript:alert(1)) [b](http://a.vn) [c](https://a.vn/"onclick="x)\n\n## <b>x</b>\n\n- <i>y</i>\n\n```\n</code></pre><script>\n```\n\n`<svg>`');
  assert.ok(!/<(img|script|svg|b|i)\b/i.test(html), html);
  assert.ok(!/href="(?!https:)/.test(html), html);
  assert.ok(!/"\s*onclick/.test(html), html);
});

test('markdown keeps an unclosed code block and an unknown heading level readable', () => {
  assert.ok(markdown('```\nabc').includes('<pre><code>abc</code></pre>'));
  assert.ok(markdown('# Tiêu đề lớn').includes('<h2 id="muc-1">Tiêu đề lớn</h2>'), 'the page has its own h1');
  assert.ok(markdown('### Nhỏ').includes('<h3>Nhỏ</h3>'));
  assert.equal(markdown(''), '');
});

test('reading time: 200 words a minute, never 0', () => {
  assert.equal(readMinutes('một hai'), 1);
  assert.equal(readMinutes('từ '.repeat(500)), 3);
});

// n published articles, one a day, the last one the newest
async function filled(n, over = () => ({})) {
  const db = fakeD1();
  for (let i = 1; i <= n; i++) {
    const { id } = await store.create(db, article({ title: `Bài thử nghiệm số ${i}`, ...over(i) }), { now: `2026-12-${String(i).padStart(2, '0')}T01:00:00.000Z` });
    await store.setStatus(db, id, 'published', { now: `2026-12-${String(i).padStart(2, '0')}T02:00:00.000Z` });
  }
  return db;
}

test('a new article is a draft: not listed, not served; its address comes from the title and is never taken twice', async () => {
  const db = fakeD1();
  const a = await store.create(db, article({ title: 'Đổi mật khẩu: 5 việc cần làm!' }));
  const b = await store.create(db, article({ title: 'Đổi mật khẩu 5 việc cần làm' }));
  assert.equal(a.slug, 'doi-mat-khau-5-viec-can-lam');
  assert.equal(b.slug, 'doi-mat-khau-5-viec-can-lam-2');
  assert.deepEqual(await store.published(db, {}), { items: [], total: 0 });
  assert.equal(await store.bySlug(db, a.slug), null);
  assert.equal((await store.bySlug(db, a.slug, { any: true })).title, 'Đổi mật khẩu: 5 việc cần làm!');
  assert.equal((await store.create(db, article({ title: '日本語のニュース記事のタイトル' }))).slug, 'bai-viet');
});

test('published: newest first, by page and by category', async () => {
  const db = await filled(12, (i) => (i % 2 ? {} : { category: 'ai' }));
  const one = await store.published(db, { page: 1, size: 5 }), three = await store.published(db, { page: 3, size: 5 });
  assert.deepEqual(one.items.map((x) => x.title.split(' ').pop()), ['12', '11', '10', '9', '8']);
  assert.equal(one.total, 12);
  assert.deepEqual(three.items.map((x) => x.title.split(' ').pop()), ['2', '1']);
  const ai = await store.published(db, { category: 'ai', size: 50 });
  assert.equal(ai.total, 6);
  assert.ok(ai.items.every((x) => x.category === 'ai'));
  assert.deepEqual(ai.items[0].tags, ['Windows 11'], 'JSON columns come back as arrays');
});

test('the article before and the one after, by date', async () => {
  const db = await filled(3);
  const at = async (n) => store.neighbours(db, await store.bySlug(db, `bai-thu-nghiem-so-${n}`));
  assert.deepEqual([(await at(2)).older.slug, (await at(2)).newer.slug], ['bai-thu-nghiem-so-1', 'bai-thu-nghiem-so-3']);
  assert.equal((await at(1)).older, null);
  assert.equal((await at(3)).newer, null);
});

test('two articles of the same moment still have an order', async () => {
  const db = fakeD1(), when = '2026-12-01T00:00:00.000Z';
  for (const t of ['Bài thứ nhất đây', 'Bài thứ hai đây']) await store.setStatus(db, (await store.create(db, article({ title: t }))).id, 'published', { now: when });
  const one = await store.bySlug(db, 'bai-thu-nhat-day'), two = await store.bySlug(db, 'bai-thu-hai-day');
  assert.equal((await store.neighbours(db, one)).newer.slug, two.slug);
  assert.equal((await store.neighbours(db, two)).older.slug, one.slug);
});

test('related: shared tags first, then the same category; never itself, a draft or an unrelated one', async () => {
  const db = await filled(6, (i) => ({
    1: { category: 'ai', tags: ['Copilot', 'Office'] }, 2: { category: 'bao-mat', tags: ['copilot', 'Office'] }, 3: { category: 'ai', tags: [] },
    4: { category: 'meo', tags: ['Bàn phím'] }, 5: { category: 'ai', tags: ['Copilot'] }, 6: { category: 'ai', tags: ['Copilot', 'Office'] },
  })[i]);
  await store.create(db, article({ title: 'Bản nháp liên quan', category: 'ai', tags: ['Copilot', 'Office'] }));
  const rel = await store.related(db, await store.bySlug(db, 'bai-thu-nghiem-so-6'));
  assert.deepEqual(rel.map((x) => x.slug.split('-').pop()), ['1', '2', '5']);
  assert.deepEqual(await store.related(db, await store.bySlug(db, 'bai-thu-nghiem-so-4')), []);
});

test('status: publishing dates the article once; taking it down hides it', async () => {
  const db = fakeD1(), { id, slug } = await store.create(db, article());
  await store.setStatus(db, id, 'published', { now: '2026-12-01T00:00:00.000Z' });
  await store.setStatus(db, id, 'removed', { now: '2026-12-02T00:00:00.000Z' });
  assert.equal(await store.bySlug(db, slug), null);
  await store.setStatus(db, id, 'published', { now: '2026-12-03T00:00:00.000Z' });
  assert.equal((await store.bySlug(db, slug)).published_at, '2026-12-01T00:00:00.000Z');
  assert.equal(await store.setStatus(db, 999, 'published'), false);
  await assert.rejects(store.setStatus(db, id, 'lạ'));
});

test('an article is on the web from the very moment it is published', async () => {
  const db = fakeD1(), { id, slug } = await store.create(db, article());
  for (let i = 0; i < 300; i++) { // the clock of the database may run a little behind the one that dates the article
    await db.prepare('UPDATE articles SET published_at = NULL WHERE id = ?').bind(id).run();
    await store.setStatus(db, id, 'published');
    assert.ok(await store.bySlug(db, slug), 'time ' + i);
  }
});

test('an edit keeps the address, and one made on an old copy is refused', async () => {
  const db = fakeD1(), { id, slug } = await store.create(db, article(), { now: '2026-12-01T00:00:00.000Z' });
  assert.equal(await store.update(db, id, article({ title: 'Tiêu đề hoàn toàn khác' }), '2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z'), true);
  const now = await store.byId(db, id);
  assert.deepEqual([now.slug, now.title, now.updated_at], [slug, 'Tiêu đề hoàn toàn khác', '2026-12-02T00:00:00.000Z']);
  assert.equal(await store.update(db, id, article(), '2026-12-01T00:00:00.000Z'), false);
});

test('the main source (the first) already used is found whatever the article\'s status; articles of the assistant are counted on the day they show', async () => {
  const db = fakeD1(), { id } = await store.create(db, article(), { ai: true, publish: true, now: '2026-12-31T01:00:00.000Z' });
  await store.setStatus(db, id, 'removed');
  assert.equal((await store.usedSource(db, 'https://www.microsoft.com/vi-vn/')).id, id);
  assert.equal(await store.usedSource(db, 'https://b.vn/'), null);
  await store.create(db, article(), { publish: true, now: '2026-12-31T01:00:00.000Z' });
  await store.create(db, article(), { ai: true, publish: true, at: '2027-01-02T01:00:00.000Z', now: '2026-12-31T01:00:00.000Z' });
  assert.equal(await store.aiBetween(db, '2026-12-31T00:00:00.000Z', '2027-01-01T00:00:00.000Z'), 1);
  assert.equal(await store.aiBetween(db, '2026-12-31T01:00:00.001Z', '2027-01-01T00:00:00.000Z'), 0);
  assert.equal(await store.aiBetween(db, '2027-01-02T00:00:00.000Z', '2027-01-03T00:00:00.000Z'), 1);
});

test('the same page is the same source, however its link was copied', async () => {
  const db = fakeD1(), src = (url) => article({ sources: [{ title: 'Nguồn', url }] });
  const { id } = await store.create(db, src('https://a.vn/tin/1?hl=vi&utm_source=rss#top'));
  await store.create(db, article({ sources: [] }));
  await store.create(db, src('/tin/bai-cua-toi'));
  for (const url of ['https://a.vn/tin/1?hl=vi', 'https://a.vn/tin/1/?hl=vi', 'https://a.vn/tin/1?UTM_medium=x&hl=vi#muc-2']) assert.equal((await store.usedSource(db, url))?.id, id, url);
  for (const url of ['https://a.vn/tin/1', 'https://a.vn/tin/1?hl=en', 'https://a.vn/tin/12?hl=vi', 'https://b.vn/tin/1?hl=vi']) assert.equal(await store.usedSource(db, url), null, url);
});

// the free plan of D1 counts every row a query goes through, and stops for the day at 5 million
test('an article page does not count every article, and the pinned one is found without going through them all', async () => {
  const db = await filled(3), asked = [], spy = { prepare(sql) { asked.push(sql); return db.prepare(sql); } };
  await store.related(spy, await store.bySlug(db, 'bai-thu-nghiem-so-2'));
  await store.search(spy, { q: 'bài' });
  assert.deepEqual(asked.filter((sql) => /COUNT/i.test(sql)), []);
  asked.length = 0;
  await store.pinned(spy);
  const plan = (await db.prepare('EXPLAIN QUERY PLAN ' + asked[0]).all()).results.map((x) => x.detail).join();
  assert.match(plan, /pinned=\?/);
});
