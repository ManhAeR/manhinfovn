// The admin page (/admin) and its API (/api/admin/content), for the owner only (src/admin/access.js).
// KV CONTENT: "content" = { version, savedAt, data } is what the site shows; every save is also kept as
// "history:<savedAt>" = { savedAt, email, data }, newest first in "history-index" (20 at most).
import { DEFAULT, isContent, SECTION_KEYS } from '../content.js';
import { sendTelegram } from '../telegram.js';
import { adminEmail } from './access.js';
import { schema } from './schema.js';
import { validate, framePaths } from './validate.js';

const MAX_BODY = 512 * 1024;
const KEEP = 20;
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
    if ((path !== '/admin' && path !== '/admin/') || (request.method !== 'GET' && request.method !== 'HEAD')) return text(404, 'Không có trang này.');
    const res = await env.ASSETS.fetch(new Request(new URL('/admin/', url), { method: request.method }));
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(HEADERS)) headers.set(k, v);
    return new Response(res.body, { status: res.status, headers });
  }
  if (path !== '/api/admin/content') return json(404, { error: 'Không có API này.' });
  if (!env.CONTENT) return json(500, { error: 'Chưa gắn kho KV CONTENT (xem docs/huong-dan-trang-quan-tri.md).' });
  if (request.method === 'GET') {
    const cur = await current(env);
    return cur ? json(200, { ...cur, schema: schema() }) : json(503, { error: 'Chưa đọc được nội dung đang lưu, thử lại sau ít phút.' });
  }
  if (request.method === 'PUT') return save(request, env, ctx, who, url);
  return json(405, { error: 'Không hỗ trợ.' });
}

// the saved content, or default.json when nothing valid is saved; null when KV cannot be read (never save over it blind)
async function current(env) {
  try {
    const saved = await env.CONTENT.get('content', 'json');
    if (saved && isContent(saved.data)) return { version: String(saved.version), savedAt: saved.savedAt || null, data: saved.data };
    return { version: 'default', savedAt: null, data: DEFAULT };
  } catch (err) {
    console.error('admin: KV read failed', String(err));
    return null;
  }
}

async function save(request, env, ctx, who, url) {
  if (request.headers.get('Origin') !== url.origin) return json(403, { error: 'Yêu cầu không đến từ trang quản trị.' });
  const tooBig = () => json(413, { error: 'Nội dung quá lớn (tối đa 512 KB).' });
  if (+(request.headers.get('Content-Length') || 0) > MAX_BODY) return tooBig();
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY) return tooBig();
  let body;
  try { body = JSON.parse(raw); } catch { return json(400, { error: 'Dữ liệu gửi lên không phải JSON.' }); }
  if (!body || typeof body !== 'object') return json(400, { error: 'Dữ liệu gửi lên không hợp lệ.' });

  const cur = await current(env);
  if (!cur) return json(503, { error: 'Chưa đọc được nội dung đang lưu, thử lại sau ít phút.' });
  // shortcut: version check then write is not atomic in KV; enough for one editor, use a Durable Object for several
  if (String(body.version) !== cur.version) return json(409, { error: 'Nội dung đã đổi ở tab khác (hoặc máy khác) từ lúc bạn mở. Tải lại để lấy bản mới rồi sửa tiếp.' });

  const data = body.data;
  const problems = validate(data);
  if (!problems.length) {
    for (const { path, href } of framePaths(data)) {
      const res = await env.ASSETS.fetch(new Request(new URL(href, url)));
      // /tools/x and /tools/x/index.html answer with a redirect to /tools/x/: the frame needs that exact path
      const to = res.status >= 300 && res.status < 400 && res.headers.get('location');
      if (to) problems.push({ path, msg: `Trang này nằm ở ${new URL(to, url).pathname}, sửa đường dẫn thành vậy.` });
      else if (res.status !== 200) problems.push({ path, msg: `Trang ${href} chưa có trên web.` });
    }
  }
  if (problems.length) return json(400, { error: `Chưa lưu: còn ${problems.length} lỗi.`, problems });

  stampDates(cur.data, data);
  const savedAt = new Date().toISOString(), version = crypto.randomUUID();
  let index = [];
  try { index = (await env.CONTENT.get('history-index', 'json')) || []; } catch { /* a lost index only drops old copies from the list */ }
  const next = [savedAt, ...index.filter((k) => k !== savedAt)];
  await env.CONTENT.put('history:' + savedAt, JSON.stringify({ savedAt, email: who.email, data }));
  await env.CONTENT.put('history-index', JSON.stringify(next.slice(0, KEEP)));
  await env.CONTENT.put('content', JSON.stringify({ version, savedAt, data }));
  for (const old of next.slice(KEEP)) later(ctx, env.CONTENT.delete('history:' + old).catch(() => {}));

  if (!who.dev) later(ctx, notify(env, who.email, cur.data, data));
  return json(200, { version, savedAt });
}

const vnDay = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const without = (o, k) => { const c = { ...o }; delete c[k]; return c; };

// sitemap lastmod: a tool that changed, and /home when the home page or a section page changed
function stampDates(old, data) {
  const day = vnDay();
  for (const t of data.site.tools) {
    const before = old.site.tools.find((x) => x.key === t.key);
    if (!before || !same(without(before, 'updatedAt'), without(t, 'updatedAt'))) t.updatedAt = day;
  }
  if (!['home', ...SECTION_KEYS].every((k) => same(without(old.pages[k], 'updatedAt'), without(data.pages[k], 'updatedAt')))) data.pages.home.updatedAt = day;
}

// the paths of the values that differ, e.g. "site.coffee.account"
export function changedPaths(a, b, path = '') {
  const obj = (v) => v && typeof v === 'object';
  if (obj(a) && obj(b) && Array.isArray(a) === Array.isArray(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => changedPaths(a[k], b[k], path ? `${path}.${k}` : k));
  }
  return same(a, b) ? [] : [path];
}

const COFFEE = { price: 'Giá một ly', bankCode: 'Mã ngân hàng', account: 'Số tài khoản', holder: 'Chủ tài khoản' };

async function notify(env, email, old, data) {
  const when = new Date(Date.now() + 7 * 3600e3).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*/, '$3/$2/$1 $4');
  const n = changedPaths(old, data).length;
  const lines = [`📝 ĐÃ LƯU NỘI DUNG MANH.INFO.VN`, `🕒 ${when} (giờ Việt Nam)`, `👤 ${email}`, `✏️ ${n} chỗ thay đổi`];
  for (const [k, label] of Object.entries(COFFEE)) {
    if (!same(old.site.coffee[k], data.site.coffee[k])) lines.push(`⚠️ Mời cà phê – ${label}: ${old.site.coffee[k]} → ${data.site.coffee[k]}`);
  }
  const r = await sendTelegram(env, lines.join('\n'));
  if (!r.ok) console.error('admin: Telegram not sent', r.error_code, r.description);
}
