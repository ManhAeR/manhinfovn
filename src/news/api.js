// Articles coming in. /api/tin: the writing assistant, which asks the owner first (Telegram); its key (npx wrangler secret put NEWS_PUBLISH_TOKEN)
// puts an article on the web, now or at a time, changes that time, adds an update on top of one of its own, changes a dead link in one, stores a picture for one, and reads the list. /api/tin/xem: a reader opened an article (public/js/tin.js). /api/admin/tin: the owner, already checked by src/admin/api.js, who writes drafts and publishes them.
import { checkArticle, sourceUrl, CATEGORIES, MAX_SOURCES } from './validate.js';
import { pictures } from './markdown.js';
import * as store from './store.js';
import { forget } from './kept.js';
import { storeFile, fileExists, spaceUsed } from '../files.js';
import { sendTelegram } from '../telegram.js';
import { loadContent } from '../content.js';
import { articleAlone } from '../render/news.js';

const MAX_BODY = 350 * 1024, MAX_COVER = 200 * 1024, MAX_PICTURE = 2 * 1024 * 1024, KEEP_COVER = 120 * 86400, A_DAY = 30, SEEN = 180, MANY = 1000, MIN_TOKEN = 32, MAX_TOPICS = 20, MAX_REASON = 300;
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

// the day in Viet Nam that holds this moment: its first one and the first of the next, as UTC times
const vnDay = (at = Date.now()) => [0, 1].map((d) => new Date((Math.floor((at + 7 * 3600e3) / 864e5) + d) * 864e5 - 7 * 3600e3).toISOString());
const full = async (env, at) => ((await store.aiBetween(env.NEWS, ...vnDay(at))) >= A_DAY ? json(429, { error: `Ngày này đã nhận đủ ${A_DAY} bài.` }) : null);

// the share picture of an article, a JPEG in base64: undefined when there is none, null when it is not one
function coverOf(v) {
  if (v === undefined) return undefined;
  try {
    const b = Uint8Array.from(atob(typeof v === 'string' ? v : '*'), (c) => c.charCodeAt(0));
    return b.length <= MAX_COVER && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? b.buffer : null;
  } catch { return null; }
}

// GET /tin/anh/<slug>.jpg: the picture sent with the article, else the one of its category; null when no such article is on the web
export async function serveCover(request, env, slug) {
  const headers = { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=3600' };
  const one = await store.bySlug(env.NEWS, slug); // first: the picture of an article taken down, or still to come, is not public
  if (!one) return null;
  const { value } = await env.CONTENT.getWithMetadata('cover:' + slug, { type: 'stream', cacheTtl: 3600 });
  if (value) {
    if (request.method === 'HEAD') await value.cancel();
    return new Response(request.method === 'HEAD' ? null : value, { headers });
  }
  return Object.hasOwn(CATEGORIES, one.category) ? env.ASSETS.fetch(new Request(new URL(`/og/og-tin-${one.category}.jpg`, request.url), { method: request.method })) : null;
}

// POST { slug, plan: 'now' | 'drop' }: an article of the assistant still waiting for its time goes on the web now, or never
async function changePlan(env, { slug, plan }) {
  if (plan !== 'now' && plan !== 'drop') return json(400, { error: 'Chỉ nhận "now" hoặc "drop".' });
  const one = await store.bySlug(env.NEWS, String(slug), { any: true });
  if (!one?.ai || one.status !== 'published' || live(one)) return json(409, { error: 'Bài này không còn chờ tới giờ đăng.' });
  const no = plan === 'now' && one.published_at >= vnDay()[1] ? await full(env) : null;
  if (no) return no;
  await store.setStatus(env.NEWS, one.id, plan === 'now' ? 'published' : 'removed', { at: plan === 'now' ? new Date().toISOString() : null });
  return json(200, { id: one.id, slug: one.slug, link: '/tin/' + one.slug });
}

// POST { slug, add }: what changed since, put on top of an article of the assistant that is on the web; the owner said yes on Telegram
async function addUpdate(env, { slug, add }) {
  const text = typeof add === 'string' ? add.replace(/\r\n?/g, '\n').trim() : '', n = Array.from(text).length;
  if (n < 30 || n > 1500 || pictures(text).length) return json(400, { error: 'Phần cập nhật cần từ 30 đến 1500 ký tự, không chèn ảnh.' });
  const one = await store.bySlug(env.NEWS, String(slug));
  if (!one?.ai) return json(404, { error: 'Không có bài này trên web.' });
  const note = `**Cập nhật ${new Date(Date.now() + 7 * 3600e3).toISOString().replace(/^(\d+)-(\d+)-(\d+).*/, '$3/$2/$1')}:** ${text}\n\n`;
  if (!one.body.startsWith(note)) { // sent again because the first answer was lost
    // one from before the limit keeps the sources it has: the page shows the first MAX_SOURCES
    const { value, problems } = checkArticle({ ...one, body: note + one.body, sources: one.sources.slice(0, MAX_SOURCES) }, { needSource: false });
    if (problems.length) return invalid(problems);
    if (!(await store.update(env.NEWS, one.id, { ...value, sources: one.sources }, one.updated_at))) return json(409, { error: 'Bài này vừa được sửa, thử lại.' });
  }
  return json(200, { id: one.id, slug: one.slug, link: '/tin/' + one.slug });
}

// POST { slug, swap: { from, to } }: a link that died gives way to another in an article of the assistant; the owner said yes on Telegram
async function swapLink(env, { slug, swap }) {
  const from = typeof swap?.from === 'string' ? swap.from.trim() : '', to = sourceUrl(swap?.to);
  if (!/^https?:\/\/./.test(from) || !to?.startsWith('https://') || /[\s()<>[\]"|]/.test(from + to)) return json(400, { error: 'Cần link cũ và link thay dạng https://.' });
  const one = await store.bySlug(env.NEWS, String(slug));
  if (!one?.ai) return json(404, { error: 'Không có bài này trên web.' });
  // the whole address only: https://a.vn/x must not touch https://a.vn/x/2
  const whole = new RegExp('(?<![^\\s(<["|])' + from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[.,;:!?]*(?:[\\s()<>\\]"|*]|$))', 'g'), same = sourceUrl(from);
  const body = one.body.replace(whole, () => to), sources = one.sources.map((s) => (s.url === from || s.url === same ? { ...s, url: to } : s));
  if (body !== one.body || sources.some((s, i) => s !== one.sources[i])) {
    const { value, problems } = checkArticle({ ...one, body, sources: sources.slice(0, MAX_SOURCES) }, { needSource: false });
    if (problems.length) return invalid(problems);
    if (!(await store.update(env.NEWS, one.id, { ...value, sources }, one.updated_at))) return json(409, { error: 'Bài này vừa được sửa, thử lại.' });
  } else if (!one.body.includes(to) && !one.sources.some((s) => s.url === to)) return json(404, { error: 'Bài không còn link này.' }); // else sent again: the first answer was lost
  return json(200, { id: one.id, slug: one.slug, link: '/tin/' + one.slug });
}

// POST ?anh=<name>.jpg with the bytes of a screenshot the owner sent on Telegram: kept with the other files, the article that follows shows it
async function addPicture(request, env, name) {
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_PICTURE) return json(413, { error: 'Ảnh quá lớn (tối đa 2 MB).' });
  if (!/\.jpg$/i.test(name)) return json(400, { error: 'Chỉ nhận ảnh .jpg.' });
  const { item, status, error } = await storeFile(env, name, { headers: new Headers(), arrayBuffer: async () => bytes });
  return item ? json(201, { href: item.href }) : json(status, { error });
}

export async function handleNewsApi(request, env, ctx) {
  if (!(await keyOk(request, env.NEWS_PUBLISH_TOKEN))) return json(401, { error: 'Khóa không đúng.' });
  if (request.method !== 'GET' && request.method !== 'POST') return NO_METHOD();
  try {
    if (request.method === 'GET') {
      if (new URL(request.url).searchParams.get('kho') !== null) return json(200, await spaceUsed(env));
      // the assistant looks for news of the last two weeks and must not write one again; ?nhieu: its weekly report and the check of links look back two months
      const items = (await store.latest(env.NEWS, new URL(request.url).searchParams.has('nhieu') ? MANY : SEEN)).map((x) => ({ title: x.title, category: x.category, tags: x.tags, status: x.status, created_at: x.created_at, views: x.views, ways: x.ways, sources: x.sources.map((s) => s.url),
        ...(x.reason ? { reason: x.reason } : {}), ...(x.status === 'published' ? { link: '/tin/' + x.slug, published_at: x.published_at } : {}) }));
      return json(200, { pictures: true, image: true, auto: true, categories: Object.fromEntries(Object.entries(CATEGORIES).map(([k, c]) => [k, c.name])), topics: (await store.topics(env.NEWS)).map((t) => t.text), items });
    }
    const picture = new URL(request.url).searchParams.get('anh');
    if (picture !== null) return await addPicture(request, env, picture);
    if (+(request.headers.get('Content-Length') || 0) > MAX_BODY) return json(413, { error: 'Bài quá lớn (tối đa 350 KB).' });
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY) return json(413, { error: 'Bài quá lớn (tối đa 350 KB).' });
    let body;
    try { body = JSON.parse(raw); } catch { return json(400, { error: 'Dữ liệu gửi lên không phải JSON.' }); }
    if (body?.plan !== undefined) return await changePlan(env, body);
    if (body?.add !== undefined) return await addUpdate(env, body);
    if (body?.swap !== undefined) return await swapLink(env, body);
    // own: the words of the owner (a greeting, a notice), which no other site could have published
    const { value, problems } = checkArticle(body, { needSource: body?.own !== true });
    if (problems.length) return invalid(problems);
    for (const href of [...pictures(value.body).map((p) => p.href), ...(value.image ? [value.image] : [])]) if (!(await fileExists(env, href))) return json(400, { error: `Ảnh ${href} chưa có trong kho Ảnh & tệp.` });
    const at = body.at === undefined ? null : planned(body.at), pic = coverOf(body.cover);
    if (body.at !== undefined && !at) return json(400, { error: 'Giờ hẹn phải ở phía trước, trong vòng một năm.' });
    if (pic === null) return json(400, { error: `Ảnh bìa phải là JPEG, tối đa ${MAX_COVER / 1024} KB.` });
    // the weekly round-up names articles of this site, which may be named again; an address made up by the assistant is caught here
    const own = new Set([...value.sources.map((s) => s.url), ...[...value.body.matchAll(/\]\((\/tin\/[^)\s]*)\)/g)].map((m) => m[1])].filter((u) => u.startsWith('/tin/')));
    for (const u of own) if (!(await store.bySlug(env.NEWS, u.slice(5)))) return json(400, { error: `Không có bài ${u} trên web.` });
    const main = value.sources[0]?.url, used = !main || own.has(main) ? null : await store.usedSource(env.NEWS, main);
    if (used) return json(409, { error: `Nguồn chính (dòng đầu) đã dùng ở bài "${used.title}".` });
    // shortcut: counted, then written, so two articles sent at the same moment can pass the cap by one; a lock when more than one assistant writes
    const no = await full(env, at ? Date.parse(at) : undefined);
    if (no) return no;
    const made = await store.create(env.NEWS, value, { ai: body.auto === true ? 2 : 1, publish: true, at });
    made.link = '/tin/' + made.slug;
    if (at) made.at = at;
    // four months, then the picture of its category: thirty a day for ever would fill KV (1 GB), and the admin page could not save
    if (pic) await env.CONTENT.put('cover:' + made.slug, pic, { expirationTtl: KEEP_COVER }).catch((err) => console.error('news: no picture of its own', String(err)));
    const told = sendTelegram(env, `📰 BÀI MỚI ${at ? `HẸN ĐĂNG ${new Date(Date.parse(at) + 7 * 3600e3).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*/, '$4 $3/$2/$1')}` : 'ĐÃ ĐĂNG'}\n\n${value.title}\n📂 ${CATEGORIES[value.category].name}\n\n${value.summary}\n\nXem tại ${new URL(made.link, request.url).href}`)
      .then((r) => { if (!r.ok) console.error('news: Telegram not sent', r.error_code, r.description); });
    if (ctx?.waitUntil) ctx.waitUntil(told); else await told;
    return json(201, made);
  } catch (err) { return down(err); }
}

// where a reader came from, as one of a few words; the host itself is never stored. First match wins
const WAYS = [
  ['direct', /^$/], ['site', /^manh\.info\.vn$/], ['facebook', /^(.+\.)?(facebook\.com|fb\.com|fb\.me|messenger\.com)$|^com\.facebook\./],
  ['search', /^(www\.)?(google\.[a-z.]{2,6}|bing\.com|coccoc\.com|duckduckgo\.com|ecosia\.org|yandex\.[a-z]{2,3})$|^([a-z]+\.)?search\.(yahoo|brave)\.com$|^com\.google\.android\.googlequicksearchbox$/],
  ['other', /./],
];
const wayOf = (ref) => (typeof ref === 'string' && ref.length <= 255 ? WAYS.find(([, re]) => re.test(ref.toLowerCase()))?.[0] || 'other' : '');

// POST { slug, ref }: one more reader, and the site they came from. Nothing about the reader is stored; the address only serves the limit (VIEW_LIMIT), which forgets it.
// The answer is the same whether it counted or not.
export async function countView(request, env) {
  if (request.method !== 'POST') return NO_METHOD();
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json(403, { error: 'Yêu cầu không hợp lệ.' });
  const size = +(request.headers.get('Content-Length') || 0);
  if (!(size > 0 && size <= 1000)) return json(413, { error: 'Yêu cầu không hợp lệ.' }); // before the body is read: anyone may post here
  let slug, ref;
  try { ({ slug, ref } = JSON.parse(await request.text())); } catch { /* below */ }
  if (typeof slug !== 'string') return json(400, { error: 'Yêu cầu không hợp lệ.' });
  try {
    if (!env.VIEW_LIMIT || (await env.VIEW_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || '' })).success) await store.countView(env.NEWS, slug, wayOf(ref));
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
    return json(200, { html: articleAlone(await loadContent(env), { ...value, slug: '', status: 'published', published_at: null, ai: [1, 2].includes(read.body.ai) ? read.body.ai : 0, sources: value.sources.filter((s) => s.url && s.title) }) });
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
      await forget(env);
      return json(200, await store.byId(env.NEWS, id));
    }
    const { value, problems } = checkArticle(read.body, { needSource: false });
    if (problems.length) return invalid(problems);
    if (!id) return json(201, await store.byId(env.NEWS, (await store.create(env.NEWS, value)).id));
    if (!(await store.update(env.NEWS, id, value, String(read.body.updated_at)))) return json(409, { error: 'Bài này đã đổi ở tab khác từ lúc bạn mở. Chép phần đang viết ra ngoài, mở lại bài rồi sửa tiếp.' });
    await forget(env);
    return json(200, await store.byId(env.NEWS, id));
  } catch (err) { return down(err); }
}
