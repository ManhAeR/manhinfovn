// Articles coming in. /api/tin: the writing assistant, with one of two keys (npx wrangler secret put <name>). NEWS_TOKEN sends drafts;
// NEWS_PUBLISH_TOKEN, for a sender that asks the owner first (Telegram), puts the article on the web. Both read the list, nothing else. /api/tin/xem: a reader opened an article (public/js/tin.js). /api/admin/tin: the owner, already checked by src/admin/api.js, who publishes drafts.
import { checkArticle, CATEGORIES } from './validate.js';
import * as store from './store.js';
import { sendTelegram } from '../telegram.js';
import { loadContent } from '../content.js';
import { articleAlone } from '../render/news.js';

const MAX_BODY = 64 * 1024, A_DAY = 6, MIN_TOKEN = 32, MAX_TOPICS = 20, MAX_REASON = 300;
export const json = (status, data) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' },
});
const down = (err) => { console.error('news: database failed', String(err)); return json(503, { error: 'Kho bài viết đang gián đoạn, thử lại sau ít phút.' }); };
const invalid = (problems) => json(400, { error: 'Bài chưa đạt yêu cầu: ' + problems.map((p) => p.msg).join(' '), problems });
const NO_METHOD = () => json(405, { error: 'Không hỗ trợ.' });

// digests of equal length are compared, so the time taken tells nothing about the key
export async function keyOk(request, key) {
  const want = String(key || '').trim(), got = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') || '')?.[1];
  if (want.length < MIN_TOKEN || !got) return false;
  const [a, b] = await Promise.all([want, got].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))));
  return a.reduce((diff, x, i) => diff | (x ^ b[i]), 0) === 0;
}

const live = (x) => x.status === 'published' && x.published_at <= new Date().toISOString();

// midnight in Viet Nam, as a UTC time
const vnMidnight = () => new Date(Math.floor((Date.now() + 7 * 3600e3) / 864e5) * 864e5 - 7 * 3600e3).toISOString();

export async function handleNewsApi(request, env, ctx) {
  const publish = await keyOk(request, env.NEWS_PUBLISH_TOKEN);
  if (!publish && !(await keyOk(request, env.NEWS_TOKEN))) return json(401, { error: 'Khóa không đúng.' });
  if (request.method !== 'GET' && request.method !== 'POST') return NO_METHOD();
  try {
    if (request.method === 'GET') {
      // a month of articles: the assistant looks for news of the last two weeks and must not write one again
      const items = (await store.latest(env.NEWS, 30 * A_DAY)).map((x) => ({ title: x.title, category: x.category, tags: x.tags, status: x.status, created_at: x.created_at, sources: x.sources.map((s) => s.url),
        ...(x.reason ? { reason: x.reason } : {}), ...(live(x) ? { link: '/tin/' + x.slug, published_at: x.published_at } : {}) }));
      return json(200, { categories: Object.fromEntries(Object.entries(CATEGORIES).map(([k, c]) => [k, c.name])), topics: (await store.topics(env.NEWS)).map((t) => t.text), items });
    }
    if (+(request.headers.get('Content-Length') || 0) > MAX_BODY) return json(413, { error: 'Bài quá lớn (tối đa 64 KB).' });
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY) return json(413, { error: 'Bài quá lớn (tối đa 64 KB).' });
    let body;
    try { body = JSON.parse(raw); } catch { return json(400, { error: 'Dữ liệu gửi lên không phải JSON.' }); }
    const { value, problems } = checkArticle(body);
    if (problems.length) return invalid(problems);
    // the weekly round-up names articles of this site, which may be named again; an address made up by the assistant is caught here
    const own = new Set([...value.sources.map((s) => s.url), ...[...value.body.matchAll(/\]\((\/tin\/[^)\s]*)\)/g)].map((m) => m[1])].filter((u) => u.startsWith('/tin/')));
    for (const u of own) if (!(await store.bySlug(env.NEWS, u.slice(5)))) return json(400, { error: `Không có bài ${u} trên web.` });
    const main = value.sources[0].url, used = own.has(main) ? null : await store.usedSource(env.NEWS, main);
    if (used) return json(409, { error: `Nguồn chính (dòng đầu) đã dùng ở bài "${used.title}".` });
    // shortcut: counted, then written, so two drafts sent at the same moment can pass the cap by one; a lock when more than one assistant writes
    if ((await store.aiSince(env.NEWS, vnMidnight())) >= A_DAY) return json(429, { error: `Hôm nay đã nhận đủ ${A_DAY} bản nháp.` });
    const made = await store.create(env.NEWS, value, { ai: true, publish });
    if (publish) made.link = '/tin/' + made.slug;
    const told = sendTelegram(env, `📰 ${publish ? 'BÀI MỚI ĐÃ ĐĂNG' : 'BẢN NHÁP MỚI CHỜ DUYỆT'}\n\n${value.title}\n📂 ${CATEGORIES[value.category].name}\n\n${value.summary}\n\n${publish ? `Xem tại ${new URL(made.link, request.url).href}` : `Duyệt tại ${new URL('/admin', request.url).href}, phần Bài viết.`}`)
      .then((r) => { if (!r.ok) console.error('news: Telegram not sent', r.error_code, r.description); });
    if (ctx?.waitUntil) ctx.waitUntil(told); else await told;
    return json(201, made);
  } catch (err) { return down(err); }
}

// POST { slug }: one more reader. Nothing about the reader is stored; the address only serves the limit (VIEW_LIMIT), which forgets it.
// The answer is the same whether it counted or not.
export async function countView(request, env) {
  if (request.method !== 'POST') return NO_METHOD();
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json(403, { error: 'Yêu cầu không hợp lệ.' });
  const size = +(request.headers.get('Content-Length') || 0);
  if (!(size > 0 && size <= 1000)) return json(413, { error: 'Yêu cầu không hợp lệ.' }); // before the body is read: anyone may post here
  let slug;
  try { slug = JSON.parse(await request.text()).slug; } catch { /* below */ }
  if (typeof slug !== 'string') return json(400, { error: 'Yêu cầu không hợp lệ.' });
  try {
    if (!env.VIEW_LIMIT || (await env.VIEW_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || '' })).success) await store.countView(env.NEWS, slug);
  } catch (err) { console.error('news: view not counted', String(err)); }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

// when an article is to be published: an ISO time to come, at most a year away; null when it is not one
function planned(at) {
  const t = typeof at === 'string' ? Date.parse(at) : NaN;
  return t > Date.now() && t < Date.now() + 366 * 864e5 ? new Date(t).toISOString() : null;
}

// /api/admin/tin/chu-de: what the owner would like written
async function topics(request, env, id, readJson) {
  if (request.method !== (id ? 'DELETE' : 'POST')) return NO_METHOD();
  if (id) {
    if (request.headers.get('Origin') !== new URL(request.url).origin) return json(403, { error: 'Yêu cầu không đến từ trang quản trị.' });
    await store.dropTopic(env.NEWS, id);
    return json(200, {});
  }
  const read = await readJson();
  if (read instanceof Response) return read;
  const text = typeof read.body.text === 'string' ? read.body.text.replace(/\s+/g, ' ').trim() : '', n = Array.from(text).length;
  if (n < 5 || n > 200) return json(400, { error: 'Chủ đề cần từ 5 đến 200 ký tự.' });
  if ((await store.topics(env.NEWS)).length >= MAX_TOPICS) return json(400, { error: `Đã đủ ${MAX_TOPICS} chủ đề, xóa bớt rồi thêm.` });
  return json(201, await store.addTopic(env.NEWS, text));
}

// path: what follows /api/admin/tin; readJson: the reader of src/admin/api.js, which also checks where a write comes from
export async function adminNews(request, env, path, readJson) {
  const topic = /^\/chu-de(?:\/([1-9]\d{0,9}))?$/.exec(path);
  if (topic) return topics(request, env, +topic[1] || 0, readJson).catch(down);
  // the article being typed, half done as it may be: drawn, not stored
  if (path === '/xem') {
    if (request.method !== 'POST') return NO_METHOD();
    const read = await readJson();
    if (read instanceof Response) return read;
    const { value } = checkArticle(read.body);
    return json(200, { html: articleAlone(await loadContent(env), { ...value, slug: '', status: 'published', published_at: null, ai: read.body.ai ? 1 : 0, sources: value.sources.filter((s) => s.url && s.title) }) });
  }
  const m = /^(?:\/([1-9]\d{0,9})(\/status|\/pin)?)?$/.exec(path);
  if (!m) return json(404, { error: 'Không có bài này.' });
  const id = +m[1] || 0, allowed = !id ? ['GET', 'POST'] : m[2] ? ['PUT'] : ['GET', 'PUT'];
  if (!allowed.includes(request.method)) return NO_METHOD();
  try {
    if (request.method === 'GET') {
      if (!id) return json(200, { aDay: A_DAY, categories: CATEGORIES, items: await store.all(env.NEWS), topics: await store.topics(env.NEWS) });
      const one = await store.byId(env.NEWS, id);
      return one ? json(200, one) : json(404, { error: 'Không có bài này.' });
    }
    const read = await readJson();
    if (read instanceof Response) return read;
    if (m[2] === '/pin') {
      const one = await store.byId(env.NEWS, id);
      if (!one) return json(404, { error: 'Không có bài này.' });
      if (read.body.on && !live(one)) return json(400, { error: 'Chỉ ghim được bài đang trên web.' });
      await store.pin(env.NEWS, id, read.body.on === true);
      return json(200, await store.byId(env.NEWS, id));
    }
    if (m[2]) {
      if (!['published', 'removed', 'draft'].includes(read.body.status)) return json(400, { error: 'Trạng thái không hợp lệ.' });
      const { status, at: when } = read.body, reason = status === 'removed' && typeof read.body.reason === 'string' ? read.body.reason.trim() : '';
      if (Array.from(reason).length > MAX_REASON) return json(400, { error: `Lý do tối đa ${MAX_REASON} ký tự.` });
      let at = null;
      if (status === 'published' && when !== undefined) {
        at = planned(when);
        if (!at) return json(400, { error: 'Giờ hẹn phải ở phía trước, trong vòng một năm.' });
        const one = await store.byId(env.NEWS, id);
        if (one && live(one)) return json(400, { error: 'Bài đang trên web, không hẹn giờ được.' });
      }
      if (!(await store.setStatus(env.NEWS, id, status, { at, reason }))) return json(404, { error: 'Không có bài này.' });
      return json(200, await store.byId(env.NEWS, id));
    }
    const { value, problems } = checkArticle(read.body, { needSource: false, pictures: true });
    if (problems.length) return invalid(problems);
    if (!id) return json(201, await store.byId(env.NEWS, (await store.create(env.NEWS, value)).id));
    if (!(await store.update(env.NEWS, id, value, String(read.body.updated_at)))) return json(409, { error: 'Bài này đã đổi ở tab khác từ lúc bạn mở. Chép phần đang viết ra ngoài, mở lại bài rồi sửa tiếp.' });
    return json(200, await store.byId(env.NEWS, id));
  } catch (err) { return down(err); }
}
