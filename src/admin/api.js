// The admin page (/admin) and its API (/api/admin/content), for the owner only (src/admin/access.js).
// KV CONTENT: "content" = { version, savedAt, data } is what the site shows; every save is also kept as
// "history:<savedAt>" = { savedAt, email, note, changes, data }, listed newest first in "history-index" as
// { savedAt, email, note, changes } (20 at most; an index from before notes holds bare savedAt strings).
import { DEFAULT, isContent, SECTION_KEYS } from '../content.js';
import { sendTelegram } from '../telegram.js';
import { adminEmail } from './access.js';
import { schema } from './schema.js';
import { withoutLaunchGate } from '../launch.js';
import { moveOn } from './save-lock.js';
import { validate, framePaths, uploadRefs, strangeParts } from './validate.js';
import { storeFile, listFiles, fileExists, deleteFile } from '../files.js';
import { diffContent, fillPages } from '../../public/js/admin-lib.js';
import { renderPage } from '../qlvb-version.js';
import { routeFor, HOME_PERMISSIONS } from '../render/routes.js';
import { UPLOAD } from '../render/images.js';
import { adminNews } from '../news/api.js';
import { withNews, hasNews } from '../news/pages.js';
import { usingFile } from '../news/store.js';

const MAX_BODY = 512 * 1024;
const KEEP = 20, MAX_NOTE = 200;
const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' };
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' } });
const text = (status, body) => new Response(body, { status, headers: { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' } });
const later = (ctx, p) => (ctx && ctx.waitUntil ? ctx.waitUntil(p) : p);

export async function handleAdmin(request, env, ctx) {
  const url = new URL(request.url), path = url.pathname;
  // any spelling of these paths (/ADMIN/, /admin%2F…, /admin.html) is guarded, so none reaches the static admin page around the check
  const api = /^\/api\/admin/i.test(path), page = !api && /^\/admin/i.test(path);
  if (!api && !page) return null;
  const who = await adminEmail(request, env);
  if (!who) return api ? json(403, { error: 'Không có quyền vào trang quản trị.' }) : text(403, 'Không có quyền vào trang quản trị.');
  if (page) {
    if (path.startsWith(PREVIEW + '/') && (request.method === 'GET' || request.method === 'HEAD')) return preview(request, env, url);
    if ((path !== '/admin' && path !== '/admin/') || (request.method !== 'GET' && request.method !== 'HEAD')) return text(404, 'Không có trang này.');
    const res = await env.ASSETS.fetch(new Request(new URL('/admin/', url), { method: request.method }));
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(HEADERS)) headers.set(k, v);
    headers.set('permissions-policy', HOME_PERMISSIONS); // the preview frame holds the home page
    return new Response(res.body, { status: res.status, headers });
  }
  if (/^\/api\/admin\/tin(\/|$)/.test(path)) return adminNews(request, env, path.slice('/api/admin/tin'.length), () => readJson(request, url));
  if (!env.CONTENT) return json(500, { error: 'Chưa gắn kho KV CONTENT (xem docs/huong-dan-trang-quan-tri.md).' });
  const get = request.method === 'GET';
  if (path === '/api/admin/content') {
    if (get) {
      const cur = await current(env);
      return cur ? json(200, { ...cur, schema: schema() }) : json(503, { error: 'Chưa đọc được nội dung đang lưu, thử lại sau ít phút.' });
    }
    return request.method === 'PUT' ? save(request, env, ctx, who, url) : json(405, { error: 'Không hỗ trợ.' });
  }
  if (path === '/api/admin/draft') return request.method === 'PUT' ? putDraft(request, env, url) : json(405, { error: 'Không hỗ trợ.' });
  if (path === '/api/admin/history') {
    if (!get) return json(405, { error: 'Không hỗ trợ.' });
    try { return json(200, { items: await historyIndex(env) }); } catch { return json(503, { error: 'Chưa đọc được lịch sử, thử lại sau ít phút.' }); }
  }
  if (path === '/api/admin/files' || path.startsWith('/api/admin/files/')) return files(request, env, url);
  const copy = path.match(/^\/api\/admin\/history\/([^/]+)$/);
  if (copy) {
    if (!get) return json(405, { error: 'Không hỗ trợ.' });
    let id = '';
    try { id = decodeURIComponent(copy[1]); } catch { /* bad escape: not found */ }
    const saved = SAVED_AT.test(id) ? await env.CONTENT.get('history:' + id, 'json').catch(() => null) : null;
    return saved && isContent(saved.data) ? json(200, saved) : json(404, { error: 'Không còn bản lưu này.' });
  }
  return json(404, { error: 'Không có API này.' });
}

const SAVED_AT = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/;

// the saved content, or default.json when nothing valid is saved; null when KV cannot be read (never save over it blind)
async function current(env) {
  try {
    const saved = await env.CONTENT.get('content', 'json');
    if (saved && isContent(saved.data)) return { version: String(saved.version), savedAt: saved.savedAt || null, data: fillPages(saved.data, DEFAULT) };
    return { version: 'default', savedAt: null, data: DEFAULT };
  } catch (err) {
    console.error('admin: KV read failed', String(err));
    return null;
  }
}

// GET: the uploaded files; POST ?name=: a new one (the body is the file); DELETE /<name>: one the saved content does not use
async function files(request, env, url) {
  const id = url.pathname.slice('/api/admin/files/'.length), href = '/tep/' + id;
  try {
    if (!id && request.method === 'GET') return json(200, { items: await listFiles(env) });
    if (request.method !== (id ? 'DELETE' : 'POST')) return json(405, { error: 'Không hỗ trợ.' });
    if (request.headers.get('Origin') !== url.origin) return json(403, { error: 'Yêu cầu không đến từ trang quản trị.' });
    if (!id) {
      const out = await storeFile(env, url.searchParams.get('name'), request);
      return out.item ? json(200, out.item) : json(out.status, { error: out.error });
    }
    if (!UPLOAD.test(href)) return json(404, { error: 'Không có tệp này.' });
    const cur = await current(env);
    if (!cur) return json(503, { error: 'Chưa đọc được nội dung đang lưu, thử lại sau ít phút.' });
    const used = uploadRefs(cur.data).filter((r) => r.href === href);
    if (used.length) return json(409, { error: `Tệp đang dùng ở ${used.length} chỗ trên web. Bỏ ở đó, bấm Lưu, rồi xóa.`, paths: used.map((r) => r.path) });
    const article = env.NEWS && (await usingFile(env.NEWS, href));
    if (article) return json(409, { error: `Tệp đang dùng trong bài viết "${article.title}". Bỏ ảnh khỏi bài, bấm Lưu, rồi xóa.` });
    await deleteFile(env, href);
    return json(200, {});
  } catch (err) { return kvBusy('files', err); }
}

// the JSON object a write sends, or the answer refusing it (another site, too big, not JSON)
async function readJson(request, url) {
  if (request.headers.get('Origin') !== url.origin) return json(403, { error: 'Yêu cầu không đến từ trang quản trị.' });
  const tooBig = () => json(413, { error: 'Nội dung quá lớn (tối đa 512 KB).' });
  if (+(request.headers.get('Content-Length') || 0) > MAX_BODY) return tooBig();
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY) return tooBig();
  let body;
  try { body = JSON.parse(raw); } catch { return json(400, { error: 'Dữ liệu gửi lên không phải JSON.' }); }
  if (!body || typeof body !== 'object') return json(400, { error: 'Dữ liệu gửi lên không hợp lệ.' });
  return { body };
}

// KV takes one write a second for each key and can be down for a moment
function kvBusy(what, err) {
  console.error('admin: KV write failed', what, String(err));
  return json(503, { error: 'Kho lưu đang bận, chưa ghi được. Đợi vài giây rồi thử lại.' });
}

// the copy being edited, kept for the preview only: any content the pages can be built from (they escape every text),
// so a draft still holding mistakes can be looked at
async function putDraft(request, env, url) {
  const read = await readJson(request, url);
  if (read instanceof Response) return read;
  if (!isContent(read.body.data)) return json(400, { error: 'Bản nháp thiếu phần chính (thanh trên, menu, các trang).' });
  const savedAt = new Date().toISOString();
  try { await env.CONTENT.put('draft', JSON.stringify({ savedAt, data: read.body.data })); } catch (err) { return kvBusy('draft', err); }
  return json(200, { savedAt });
}

// /admin/xem-truoc/<site path>: the site's page built from the draft (or the content in use); css, js and pictures as they are.
// Relative links of the pages stay under this prefix, so the home frame shows the draft too.
const PREVIEW = '/admin/xem-truoc';
async function preview(request, env, url) {
  const rest = url.pathname.slice(PREVIEW.length);
  const asset = routeFor(rest, 200)?.article ? '/tin/' : rest.replace(/\/index\.html$/, '/').replace(/\.html$/, ''); // Cloudflare answers x.html with a redirect to x
  const res = await env.ASSETS.fetch(new Request(new URL(asset + url.search, url), { method: request.method }));
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(HEADERS)) headers.set(k, v);
  const route = res.status === 200 || res.status === 404 ? routeFor(rest, res.status) : null;
  if (!route || !(res.headers.get('content-type') || '').startsWith('text/html')) return new Response(res.body, { status: res.status, headers });
  let data = null;
  try { const d = env.CONTENT && (await env.CONTENT.get('draft', 'json')); if (d && isContent(d.data)) data = d.data; } catch { /* no draft: the content in use */ }
  if (!data) data = ((env.CONTENT && (await current(env))) || { data: DEFAULT }).data;
  if (hasNews(route)) {
    let page;
    try { page = await withNews(env, route, url, data, { any: true }); } catch (err) { console.error('admin: preview without news', String(err)); return text(503, 'Kho bài viết đang gián đoạn, thử lại sau ít phút.'); }
    if (!page) return text(404, 'Không có bài viết hoặc trang này.');
    data = page;
  }
  let html = withoutLaunchGate(await res.text()); // the editor sees the page itself, not the countdown over it
  try { html = await renderPage(html, route, data); } catch (err) { console.error('admin: preview render failed', rest, String(err)); }
  headers.delete('etag');
  headers.delete('content-length');
  if (route.variant === 'home') headers.set('permissions-policy', HOME_PERMISSIONS);
  return new Response(request.method === 'HEAD' ? null : html, { status: res.status, headers });
}

async function save(request, env, ctx, who, url) {
  const read = await readJson(request, url);
  if (read instanceof Response) return read;
  const { body } = read;
  const note = String(body.note ?? '').trim();
  if (Array.from(note).length > MAX_NOTE) return json(400, { error: `Ghi chú tối đa ${MAX_NOTE} ký tự.` });

  const cur = await current(env);
  if (!cur) return json(503, { error: 'Chưa đọc được nội dung đang lưu, thử lại sau ít phút.' });
  const outdated = () => json(409, { error: 'Nội dung đã đổi ở tab khác (hoặc máy khác) từ lúc bạn mở. Tải lại để lấy bản mới rồi sửa tiếp.' });
  if (String(body.version) !== cur.version) return outdated();

  const data = fillPages(body.data, cur.data); // a tab opened before a page was added
  const problems = validate(data);
  if (!problems.length) problems.push(...strangeParts(data, cur.data, DEFAULT));
  if (!problems.length) {
    for (const { path, href, tab, file } of framePaths(data)) {
      const res = await env.ASSETS.fetch(new Request(new URL(href, url)));
      // /tools/x and /tools/x/index.html answer with a redirect to /tools/x/: the frame needs that exact path
      const to = res.status >= 300 && res.status < 400 && res.headers.get('location');
      if (to && tab) continue; // a new tab follows the redirect by itself
      if (to) problems.push({ path, msg: `Trang này nằm ở ${new URL(to, url).pathname}, sửa đường dẫn thành vậy.` });
      else if (res.status !== 200) problems.push({ path, msg: `${file ? 'Tệp' : 'Trang'} ${href} chưa có trên web.` });
    }
  }
  if (!problems.length) {
    try {
      for (const { path, href } of uploadRefs(data)) if (!(await fileExists(env, href))) problems.push({ path, msg: `Tệp ${href} chưa có trong kho Ảnh & tệp (vừa tải lên thì đợi 1 phút).` });
    } catch (err) { return kvBusy('files', err); }
  }
  if (problems.length) return json(400, { error: `Chưa lưu: còn ${problems.length} lỗi.`, problems });

  const changes = diffContent(cur.data, data).length; // before the dates below, as the admin page counts them
  stampDates(cur.data, data);
  const savedAt = new Date().toISOString(), version = crypto.randomUUID();
  const entry = { savedAt, email: who.email, note, changes };
  try { if (!(await moveOn(env, cur.version, version))) return outdated(); } catch (err) { return kvBusy('lock', err); }
  // the site first: a write that fails here leaves nothing behind; one that fails after it only misses a line in the history
  try { await env.CONTENT.put('content', JSON.stringify({ version, savedAt, data })); } catch (err) {
    await moveOn(env, version, cur.version).catch(() => {}); // the turn goes back; if not, KV counts again after two minutes
    return kvBusy('content', err);
  }
  try {
    const next = [entry, ...(await historyIndex(env)).filter((x) => x.savedAt !== savedAt)];
    await env.CONTENT.put('history:' + savedAt, JSON.stringify({ ...entry, data }), { metadata: entry });
    await env.CONTENT.put('history-index', JSON.stringify(next.slice(0, KEEP)));
    for (const old of next.slice(KEEP)) later(ctx, env.CONTENT.delete('history:' + old.savedAt).catch(() => {}));
  } catch (err) { console.error('admin: saved, but not in the history', String(err)); }

  if (!who.dev) later(ctx, notify(env, who.email, cur.data, data, note, changes));
  return json(200, { version, savedAt, data });
}

// the saved copies, newest first. An index that is lost or cannot be read is made again from the copies themselves
// (those saved before the metadata existed show their time only), so a save never replaces it with a shorter one; throws when KV answers nothing
async function historyIndex(env) {
  let index = null;
  try { index = await env.CONTENT.get('history-index', 'json'); } catch { /* see above */ }
  if (!Array.isArray(index)) index = (await env.CONTENT.list({ prefix: 'history:' })).keys.map((k) => k.metadata || k.name.slice('history:'.length)).sort((a, b) => ((a.savedAt || a) < (b.savedAt || b) ? 1 : -1));
  return index.map((x) => (typeof x === 'string' ? { savedAt: x } : x)).filter((x) => x && typeof x.savedAt === 'string');
}

const vnDay = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const without = (o, k) => { const c = { ...o }; delete c[k]; return c; };

// sitemap lastmod: a tool that changed, / when the home page or a section page changed, and any other page of its own
function stampDates(old, data) {
  const day = vnDay();
  for (const t of data.site.tools) {
    const before = old.site.tools.find((x) => x.key === t.key);
    if (!before || !same(without(before, 'updatedAt'), without(t, 'updatedAt'))) t.updatedAt = day;
  }
  if (!['home', ...SECTION_KEYS].every((k) => same(without(old.pages[k], 'updatedAt'), without(data.pages[k], 'updatedAt')))) data.pages.home.updatedAt = day;
  for (const [k, pg] of Object.entries(data.pages)) {
    if (['home', '404', ...SECTION_KEYS].includes(k)) continue;
    const before = old.pages[k];
    if (!before || !same(without(before, 'updatedAt'), without(pg, 'updatedAt'))) pg.updatedAt = day;
    else if (before.updatedAt) pg.updatedAt = before.updatedAt; // a copy from before the date existed
  }
}

const COFFEE = { price: 'Giá một ly', bankCode: 'Mã ngân hàng', account: 'Số tài khoản', holder: 'Chủ tài khoản' };

async function notify(env, email, old, data, note, n) {
  const when = new Date(Date.now() + 7 * 3600e3).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*/, '$3/$2/$1 $4');
  const lines = [`📝 ĐÃ LƯU NỘI DUNG MANH.INFO.VN`, `🕒 ${when} (giờ Việt Nam)`, `👤 ${email}`, `✏️ ${n} chỗ thay đổi`];
  if (note) lines.push(`🗒️ ${note}`);
  for (const [k, label] of Object.entries(COFFEE)) {
    if (!same(old.site.coffee[k], data.site.coffee[k])) lines.push(`⚠️ Mời cà phê – ${label}: ${old.site.coffee[k]} → ${data.site.coffee[k]}`);
  }
  const r = await sendTelegram(env, lines.join('\n'));
  if (!r.ok) console.error('admin: Telegram not sent', r.error_code, r.description);
}
