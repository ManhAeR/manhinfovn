// The sources box of the article form (public/js/admin-tin.js). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSources, sourceLines, stateOf, newsSection } from '../public/js/admin-tin.js';

test('one source a line: a name and a link, or a link alone', () => {
  assert.deepEqual(readSources('Microsoft | https://a.vn/x?b=1|2\n\n https://b.vn/tin \nBlog Google https://c.vn/\nkhông có link'), [
    { title: 'Microsoft', url: 'https://a.vn/x?b=1|2' }, { title: 'b.vn', url: 'https://b.vn/tin' }, { title: 'Blog Google', url: 'https://c.vn/' }, { title: 'không có link', url: '' },
  ]);
  const s = [{ title: 'Tên | có gạch', url: 'https://a.vn/' }];
  assert.deepEqual(readSources(sourceLines(s)), s);
});

test('an article of this site is a source too, and a planned article has a state of its own', () => {
  assert.deepEqual(readSources('Bài của tôi | /tin/a-b\n/tin/c'), [{ title: 'Bài của tôi', url: '/tin/a-b' }, { title: '/tin/c', url: '/tin/c' }]);
  const now = Date.parse('2027-01-01T00:00:00Z');
  assert.equal(stateOf({ status: 'published', published_at: '2027-01-02T00:00:00Z' }, now), 'planned');
  assert.equal(stateOf({ status: 'published', published_at: '2026-12-02T00:00:00Z' }, now), 'published');
  assert.equal(stateOf({ status: 'draft', published_at: null }, now), 'draft');
});

// the article form on a page made of plain objects; answer(method, path, body): what the Worker says
async function editing(answer) {
  const seen = { asked: [], toasts: [], answers: true }, row = { id: 1, slug: 'a', title: 'T', summary: 'S', body: 'B', category: 'ai', tags: [], sources: [], status: 'published', published_at: '2026-01-01T00:00:00Z', views: 0, updated_at: 'u', ai: 0 };
  let buttons, boxes;
  const h = (tag, p = {}) => { const el = { tag, value: '', on: {}, addEventListener(n, f) { this.on[n] = f; }, replaceChildren() {}, focus() {}, ...p }; if (tag === 'button') buttons[p.text] = p.onclick; if (tag === 'textarea') boxes.push(el); return el; };
  globalThis.confirm = (q) => { seen.asked.push(q); return seen.answers; };
  globalThis.fetch = async (path, { method, body }) => {
    const [status, data] = (await answer(method, path, body && JSON.parse(body))) || [200, path.endsWith('/tin') ? { categories: { ai: { name: 'AI' } }, items: [row], topics: [] } : { ...row, ...(body && JSON.parse(body)), tags: [], sources: [] }];
    return new Response(JSON.stringify(data), { status });
  };
  const news = newsSection({ h, btn: (text, go) => { buttons[text] = go; return {}; }, card: () => ({}), INPUT: '', toast: (t) => seen.toasts.push(t), refresh() {}, pickPicture() {} });
  const draw = () => { buttons = {}; boxes = []; news.panel(); };
  draw(); await new Promise((r) => setTimeout(r, 5)); await buttons['Mở'](); draw();
  return { news, seen, press: (name) => buttons[name](), box: () => boxes[1], type: (text) => { boxes[1].value = text; boxes[1].on.input(); } };
}

test('taking an article down asks first when words are not saved', async () => {
  const sent = [], page = await editing((method, path) => { if (method === 'PUT') sent.push(path); });
  page.type('Đoạn vừa viết');
  page.seen.answers = false;
  await page.press('Gỡ khỏi web');
  assert.deepEqual([page.seen.asked.length, sent.length, page.news.dirty()], [1, 0, true]);
  page.seen.answers = true;
  await page.press('Gỡ khỏi web');
  assert.deepEqual([sent, page.news.dirty()], [['/api/admin/tin/1/status'], false]);
});

test('nothing can be typed while a save is on its way, and what is typed after it still counts', async () => {
  let locked;
  const page = await editing((method, path) => { if (method === 'PUT') locked = page.box().disabled; if (path.endsWith('/status')) return [503, { error: 'Gián đoạn' }]; });
  page.type('Đoạn một');
  await page.press('Lưu');
  assert.deepEqual([locked, page.box().disabled, page.news.dirty()], [true, false, false]);
  page.type('Đoạn hai');
  assert.equal(page.news.dirty(), true);
});
