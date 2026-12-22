// Worker manh.info.vn: phục vụ file tĩnh trong public/ và nhận form liên hệ ở POST /api/contact, gửi về Telegram.
// Cần 2 biến bí mật:
//   - Trên Cloudflare: npx wrangler secret put TELEGRAM_BOT_TOKEN  và  npx wrangler secret put TELEGRAM_CHAT_ID
//     (dùng "secret" chứ không dùng biến dạng Text trong dashboard: wrangler deploy sẽ xóa biến Text không có trong wrangler.jsonc)
//   - Chạy thử trên máy (wrangler dev): tạo file .dev.vars cạnh wrangler.jsonc, mỗi dòng TEN=giatri (file này không được đưa lên git)
// Token dán nguyên dạng 123456789:AA... (không thêm chữ "bot" ở đầu). Thiếu token hoặc sai dạng thì Telegram trả "Not Found".
// Tùy chọn chống spam Cloudflare Turnstile: điền site key vào TURNSTILE_SITEKEY trong public/js/home.js (dùng cho form liên hệ và nút Báo link lỗi)
// và đặt secret key bằng npx wrangler secret put TURNSTILE_SECRET. Có secret thì mọi tin gửi phải qua được ô xác minh.

// public/src/*.html: các trang mục của trang chủ (nạp trong iframe của home.html) và trang hướng dẫn
const isHtmlAsIs = (p) => p.startsWith('/src/') && p.endsWith('.html');

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/contact' && request.method === 'POST') {
      return handleContactForm(request, env);
    }
    // Pages linked by their .html name (so they also open on a plain local server): serve them as is,
    // instead of the asset layer's 307 to the extensionless URL (the home iframe loads one of its section pages on every visit).
    // Needs /src/* in run_worker_first (wrangler.jsonc).
    if (isHtmlAsIs(url.pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
      return env.ASSETS.fetch(new Request(new URL(url.pathname.slice(0, -5) + url.search, url), request));
    }
    // Studio moved to /tools/studio-xu-ly-anh-pro/: links shared before the move keep working
    if (url.pathname === '/studio-xu-ly-anh-pro' || url.pathname === '/studio-xu-ly-anh-pro.html') {
      return Response.redirect(new URL('/tools/studio-xu-ly-anh-pro/' + url.search, url), 301);
    }
    // the guide moved to /src/: links shared before the move keep working
    if (url.pathname === '/huong-dan-su-dung' || url.pathname === '/huong-dan-su-dung.html') {
      return Response.redirect(new URL('/src/huong-dan-su-dung' + url.search, url), 301);
    }
    return env.ASSETS.fetch(request);
  },
};

const json = (status, data) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' },
});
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
  // only this site's own pages may post here
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json(403, { error: 'Yêu cầu không hợp lệ.' });
  // a script can skip the Origin header, so cap how often one address may send (CONTACT_LIMIT in wrangler.jsonc)
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (env.CONTACT_LIMIT && !(await env.CONTACT_LIMIT.limit({ key: ip })).success) {
    return json(429, { error: 'Bạn gửi hơi nhanh, đợi 1 phút rồi thử lại nhé.' });
  }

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
  const name = str(body.name, 100);
  const contact = str(body.contact || body.email, 150);
  const topic = str(body.topic || body.subject, 120) || 'Không chọn chủ đề';
  const message = str(body.message, 3500); // Telegram caps one message at 4096 chars
  if (!name || !contact || !message) return json(400, { error: 'Vui lòng điền đầy đủ thông tin.' });

  if (env.TURNSTILE_SECRET && !(await turnstileOk(String(body.token || ''), env.TURNSTILE_SECRET, ip))) {
    return json(403, { error: 'Chưa xác minh được ô chống spam. Bạn tải lại trang rồi gửi lại nhé.' });
  }

  // tolerate the usual paste mistakes: spaces/newlines around the value, or a leading "bot"
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim().replace(/^bot/i, '');
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim();
  if (!/^\d+:[\w-]+$/.test(token) || !chatId) {
    console.error(`contact: ${token ? 'TELEGRAM_BOT_TOKEN sai dạng (cần 123456789:AA...)' : 'thiếu TELEGRAM_BOT_TOKEN'}${chatId ? '' : ', thiếu TELEGRAM_CHAT_ID'}`);
    return json(500, { error: 'Form liên hệ chưa được cấu hình xong. Bạn vui lòng gửi email tới contact@manh.info.vn.' });
  }

  // plain text, no parse_mode: what the visitor typed is sent as is and never grows past the cut above
  const text = `📩 LIÊN HỆ MỚI TỪ MANH.INFO.VN\n\n👤 Họ tên: ${name}\n📞 Liên hệ: ${contact}\n📌 Chủ đề: ${topic}\n💬 Nội dung:\n${message}`;

  let result;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(8000), // Telegram hanging: answer the visitor instead of spinning until the Worker times out
    });
    result = await res.json();
  } catch (err) {
    result = { ok: false, error_code: 0, description: String(err) };
  }
  if (!result.ok) {
    // 401: wrong token · 400 "chat not found": wrong TELEGRAM_CHAT_ID, or nobody pressed Start in the bot yet
    console.error('contact: Telegram error', result.error_code, result.description);
    return json(502, { error: `Chưa gửi được lời nhắn (Telegram báo lỗi ${result.error_code}). Vui lòng thử lại sau ít phút.` });
  }
  return json(200, { success: true });
}

