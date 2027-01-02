// Worker manh.info.vn: phục vụ file tĩnh trong public/, dựng lại mọi trang HTML theo nội dung (KV CONTENT, không có thì content/default.json),
// trả /sitemap.xml, nhận form liên hệ ở POST /api/contact (gửi về Telegram), và phục vụ trang quản trị /admin + /api/admin/* (src/admin/).
// Cần 2 biến bí mật:
//   - Trên Cloudflare: npx wrangler secret put TELEGRAM_BOT_TOKEN  và  npx wrangler secret put TELEGRAM_CHAT_ID
//     (dùng "secret" chứ không dùng biến dạng Text trong dashboard: wrangler deploy sẽ xóa biến Text không có trong wrangler.jsonc)
//   - Chạy thử trên máy (wrangler dev): tạo file .dev.vars cạnh wrangler.jsonc, mỗi dòng TEN=giatri (file này không được đưa lên git)
// Token dán nguyên dạng 123456789:AA... (không thêm chữ "bot" ở đầu). Thiếu token hoặc sai dạng thì Telegram trả "Not Found".
// Trang quản trị cần thêm 3 secret ACCESS_TEAM_DOMAIN, ACCESS_AUD, ADMIN_EMAIL và kho KV CONTENT: xem docs/huong-dan-trang-quan-tri.md.
// Tùy chọn chống spam Cloudflare Turnstile: điền site key vào TURNSTILE_SITEKEY trong public/js/home.js (dùng cho form liên hệ và nút Báo link lỗi)
// và đặt secret key bằng npx wrangler secret put TURNSTILE_SECRET. Có secret thì mọi tin gửi phải qua được ô xác minh.

import { renderPage } from './qlvb-version.js';
import { routeFor, HOME_PERMISSIONS } from './render/routes.js';
import { sitemapXml } from './render/sitemap.js';
import { loadContent } from './content.js';
import { serveFile } from './files.js';
import { telegramConfig, sendTelegram } from './telegram.js';
import { handleAdmin } from './admin/api.js';
import { withNews, hasNews } from './news/pages.js';
import { handleNewsApi, countView, serveCover } from './news/api.js';
import { handleHeartbeat, watch } from './heartbeat.js';
import { announce } from './indexnow.js';
import { newest } from './news/store.js';
import { addresses } from './news/kept.js';
import { rssXml } from './render/news.js';

export { SaveLock } from './admin/save-lock.js'; // the Durable Object bound as SAVE_LOCK (wrangler.jsonc)

// public/src/*.html: các trang mục của trang chủ (nạp trong iframe của index.html) và trang hướng dẫn
const isHtmlAsIs = (p) => p.startsWith('/src/') && p.endsWith('.html');

export default {
  // every minute (triggers in wrangler.jsonc): has the owner's machine gone quiet, and is there a new article for the search engines?
  async scheduled(event, env) {
    await Promise.all([
      watch(env, event.scheduledTime).catch((err) => console.error('heartbeat: not checked', String(err))),
      announce(env, event.scheduledTime).catch((err) => console.error('indexnow: not checked', String(err))),
    ]);
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const admin = await handleAdmin(request, env, ctx);
    if (admin) return admin;
    if (url.pathname === '/api/contact' && request.method === 'POST') {
      return handleContactForm(request, env);
    }
    if (url.pathname === '/api/tin/xem') return countView(request, env);
    if (url.pathname === '/api/nhip') return handleHeartbeat(request, env);
    if (url.pathname === '/api/tin') return handleNewsApi(request, env, ctx);
    if (url.pathname.startsWith('/tep/')) {
      // an uploaded file; KV down: the 404 page, not an error page
      const file = await serveFile(request, env, url.pathname).catch((err) => { console.error('files: KV read failed', String(err)); return null; });
      if (file) return file;
    }
    // Pages linked by their .html name (so they also open on a plain local server): serve them as is,
    // instead of the asset layer's 307 to the extensionless URL (the home iframe loads one of its section pages on every visit).
    // Needs /src/* in run_worker_first (wrangler.jsonc).
    const asIs = isHtmlAsIs(url.pathname) && (request.method === 'GET' || request.method === 'HEAD');
    // Studio moved to /tools/studio-xu-ly-anh-pro/: links shared before the move keep working
    if (url.pathname === '/studio-xu-ly-anh-pro' || url.pathname === '/studio-xu-ly-anh-pro.html') {
      return Response.redirect(new URL('/tools/studio-xu-ly-anh-pro/' + url.search, url), 301);
    }
    // the guide moved to /src/: links shared before the move keep working
    if (url.pathname === '/huong-dan-su-dung' || url.pathname === '/huong-dan-su-dung.html') {
      return Response.redirect(new URL('/src/huong-dan-su-dung' + url.search, url), 301);
    }
    // the home page moved from /home to /: links shared before the move keep working (the browser carries the #section over)
    if (/^\/home(\/|\.html)?$/.test(url.pathname)) return Response.redirect(new URL('/' + url.search, url), 301);
    // the page shown before the launch, kept in du-phong/
    if (/^\/trang-dang-hoan-thien(\.html)?$/.test(url.pathname)) return Response.redirect(new URL('/' + url.search, url), 301);
    if (url.pathname === '/sitemap.xml' && (request.method === 'GET' || request.method === 'HEAD')) {
      const news = env.NEWS ? await addresses(env).catch((err) => { console.error('news: sitemap without articles', String(err)); return []; }) : [];
      const xml = sitemapXml(await loadContent(env), news);
      return new Response(request.method === 'HEAD' ? null : xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (url.pathname === '/rss.xml' && env.NEWS && (request.method === 'GET' || request.method === 'HEAD')) {
      try {
        const xml = rssXml(await loadContent(env), await newest(env.NEWS, 20));
        return new Response(request.method === 'HEAD' ? null : xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
      } catch (err) { return newsDown(err); }
    }
    const pic = /^\/tin\/anh\/([a-z0-9-]+)\.jpg$/.exec(url.pathname);
    if (pic && (request.method === 'GET' || request.method === 'HEAD')) {
      const res = await serveCover(request, env, pic[1]).catch((err) => { console.error('news: no share picture', String(err)); return null; });
      if (res) return res;
    }
    const route = routeFor(url.pathname, 200);
    if (hasNews(route) && (request.method === 'GET' || request.method === 'HEAD')) {
      let page;
      try { page = await withNews(env, route, url, await loadContent(env)); } catch (err) { return newsDown(err); }
      if (!page) return servePage(new Request(new URL('/khong-co', url), request), '/khong-co', env);
      return servePage(route.article ? new Request(new URL('/tin/', url), request) : request, url.pathname, env, page);
    }
    const data = route?.offWithTool ? await loadContent(env) : null;
    if (data && !data.site.tools.some((t) => !t.hidden && routeFor(t.href, 200) === routeFor(url.pathname, 200))) {
      return servePage(new Request(new URL('/khong-co', url), request), '/khong-co', env); // no such file: the 404 page
    }
    return servePage(asIs ? new Request(new URL(url.pathname.slice(0, -5) + url.search, url), request) : request, url.pathname, env, data);
  },
};

// the articles cannot be read right now: say "later", so search engines keep the addresses
function newsDown(err) {
  console.error('news: database not read', String(err));
  return new Response('Kho bài viết đang gián đoạn, bạn tải lại trang sau ít phút nhé.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '120', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

// the asset answer, with an HTML page of src/render/routes.js rebuilt from content; anything else passes through untouched
// data: the content, when the caller has read it already
async function servePage(request, pathname, env, data) {
  if (request.method !== 'GET') return env.ASSETS.fetch(request);
  let assetReq = request;
  if (routeFor(pathname, 200) && request.headers.has('If-None-Match')) {
    // a page built from KV differs from the asset, so the asset's 304 would keep an old copy in the browser
    const headers = new Headers(request.headers);
    headers.delete('If-None-Match');
    assetReq = new Request(request, { headers });
  }
  const res = await env.ASSETS.fetch(assetReq);
  const route = res.status === 200 || res.status === 404 ? routeFor(pathname, res.status) : null;
  if (!route || !(res.headers.get('content-type') || '').startsWith('text/html')) return res;
  let html = await res.text();
  try {
    html = await renderPage(html, route, data || (await loadContent(env)));
  } catch (err) {
    // content that a template cannot read: the static page (built from default.json) instead of an error page
    console.error('render failed, static page served:', pathname, String(err));
  }
  const headers = new Headers(res.headers);
  headers.delete('etag');
  headers.delete('content-length');
  if (route.variant === 'home') headers.set('permissions-policy', HOME_PERMISSIONS);
  return new Response(html, { status: res.status, headers });
}

const json = (status, data) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' },
});
const TELEGRAM_MAX = 4096; // Telegram's own limit, counted in UTF-16 units
const MAX_BODY = 64 * 1024; // a real message is a few KB even when the visitor pastes far past the 3500-character cut

// asks Cloudflare whether the Turnstile token from the form is genuine; no answer counts as "no"
async function turnstileOk(token, secret, ip) {
  if (!token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }), signal: AbortSignal.timeout(8000)
    });
    return (await res.json()).success === true;
  } catch { return false; }
}

async function handleContactForm(request, env) {
  // only this site's own pages may post here (every browser sends Origin with this request)
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json(403, { error: 'Yêu cầu không hợp lệ.' });
  let body;
  const tooBig = () => json(413, { error: 'Lời nhắn quá dài, bạn rút gọn rồi gửi lại nhé.' });
  if (+(request.headers.get('Content-Length') || 0) > MAX_BODY) return tooBig();
  let raw;
  try { raw = await request.text(); } catch { return json(400, { error: 'Dữ liệu gửi lên không hợp lệ.' }); }
  if (raw.length > MAX_BODY) return tooBig(); // no Content-Length (chunked): checked after reading
  try { body = JSON.parse(raw); } catch { return json(400, { error: 'Dữ liệu gửi lên không hợp lệ.' }); }
  if (!body || typeof body !== 'object') return json(400, { error: 'Dữ liệu gửi lên không hợp lệ.' });
  if (body.website) return json(200, { success: true }); // hidden honeypot field was filled: a bot, drop it quietly

  // cut by characters, not UTF-16 units, so an emoji at the cut is never split in half
  const str = (v, max) => (typeof v === 'string' ? Array.from(v.trim()).slice(0, max).join('') : '');
  // one-line boxes stay on one line: a line break in the name could add a false "Liên hệ:" line to the message below
  const line = (v, max) => str(typeof v === 'string' ? v.replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ') : v, max);
  const name = line(body.name, 100);
  const contact = line(body.contact || body.email, 150);
  const topic = line(body.topic || body.subject, 120) || 'Không chọn chủ đề';
  const message = str(body.message, 3500); // Telegram caps one message at 4096 chars
  if (!name || !contact || !message) return json(400, { error: 'Vui lòng điền đầy đủ thông tin.' });

  // a script can write any Origin header, so cap how often one address may send (CONTACT_LIMIT in wrangler.jsonc).
  // Counted here, after the checks above: a form sent with a box left empty does not use up a turn
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (env.CONTACT_LIMIT && !(await env.CONTACT_LIMIT.limit({ key: ip })).success) {
    return json(429, { error: 'Bạn gửi hơi nhanh, đợi 1 phút rồi thử lại nhé.' });
  }

  if (env.TURNSTILE_SECRET && !(await turnstileOk(String(body.token || ''), env.TURNSTILE_SECRET, ip))) {
    return json(403, { error: 'Chưa xác minh được ô chống spam. Bạn tải lại trang rồi gửi lại nhé.' });
  }

  if (!telegramConfig(env)) {
    console.error('contact: TELEGRAM_BOT_TOKEN thiếu hoặc sai dạng (cần 123456789:AA...), hoặc thiếu TELEGRAM_CHAT_ID');
    const { email } = (await loadContent(env)).site.footer;
    return json(500, { error: `Form liên hệ chưa được cấu hình xong. ${email ? `Bạn vui lòng gửi email tới ${email}.` : 'Bạn vui lòng thử lại sau.'}` });
  }

  // plain text, no parse_mode: what the visitor typed is sent as is and never grows past the cut above
  let text = `📩 LIÊN HỆ MỚI TỪ MANH.INFO.VN\n\n👤 Họ tên: ${name}\n📞 Liên hệ: ${contact}\n📌 Chủ đề: ${topic}\n💬 Nội dung:\n${message}`;
  if (text.length > TELEGRAM_MAX) text = text.slice(0, TELEGRAM_MAX - 1).replace(/[\uD800-\uDBFF]$/, '') + '…'; // an emoji counts as 2, and more

  const result = await sendTelegram(env, text);
  if (!result.ok) {
    // 401: wrong token · 400 "chat not found": wrong TELEGRAM_CHAT_ID, or nobody pressed Start in the bot yet
    console.error('contact: Telegram error', result.error_code, result.description);
    return json(502, { error: `Chưa gửi được lời nhắn (Telegram báo lỗi ${result.error_code}). Vui lòng thử lại sau ít phút.` });
  }
  return json(200, { success: true });
}

