// POST /api/contact — nhận form liên hệ ở trang chủ và chuyển thành email qua Resend (có thể báo thêm qua Telegram).
// Đặt trong Cloudflare Pages → Settings → Variables and Secrets (khóa thì chọn loại Secret):
//   RESEND_API_KEY        khóa API từ resend.com (tên miền manh.info.vn phải được xác minh trong Resend)
//   CONTACT_TO            hộp thư nhận lời nhắn, ví dụ contact@manh.info.vn
//   CONTACT_FROM          người gửi thuộc tên miền đã xác minh, ví dụ: Website MạnhNT <lienhe@manh.info.vn>
//   TURNSTILE_SECRET_KEY  (tùy chọn) chống spam bằng Cloudflare Turnstile; nhớ điền site key vào data-turnstile-sitekey của form
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID  (tùy chọn) báo thêm qua Telegram
// Chưa cấu hình kênh nào thì trả 501 để trang tự chuyển sang mở ứng dụng email như trước.

const LIMITS = { name: 100, contact: 150, topic: 120, message: 5000 };
const LABELS = { name: 'Họ tên', contact: 'Email/Số điện thoại', topic: 'Chủ đề', message: 'Nội dung' };
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
const isEmail = (s) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(s);

export async function onRequestPost({ request, env }) {
  // only this site's own pages may post here
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json(403, { error: 'Yêu cầu không hợp lệ.' });

  let body;
  try { body = await request.json(); } catch { return json(400, { error: 'Dữ liệu gửi lên không hợp lệ.' }); }
  if (!body || typeof body !== 'object') return json(400, { error: 'Dữ liệu gửi lên không hợp lệ.' });
  if (body.website) return json(200, { success: true }); // hidden honeypot field was filled: a bot, drop it quietly

  const f = {};
  for (const [k, max] of Object.entries(LIMITS)) {
    f[k] = typeof body[k] === 'string' ? body[k].trim() : '';
    if (f[k].length > max) return json(400, { error: `${LABELS[k]} quá dài (tối đa ${max} ký tự).` });
  }
  if (!f.name || !f.contact || !f.message) return json(400, { error: 'Vui lòng nhập họ tên, cách liên hệ và nội dung lời nhắn.' });

  const mail = env.RESEND_API_KEY && env.CONTACT_TO && env.CONTACT_FROM;
  const tele = env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID;
  if (!mail && !tele) return json(501, { error: 'Form liên hệ chưa được cấu hình.' });

  if (env.TURNSTILE_SECRET_KEY) {
    const form = new FormData();
    form.append('secret', env.TURNSTILE_SECRET_KEY);
    form.append('response', typeof body.token === 'string' ? body.token : '');
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) form.append('remoteip', ip);
    const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form }).then(r => r.json()).catch(() => ({}));
    if (!v.success) return json(403, { error: 'Chưa qua bước xác minh chống spam. Vui lòng thử lại.' });
  }

  const topic = f.topic || 'Lời nhắn';
  const subject = `[manh.info.vn] ${topic} — ${f.name}`.replace(/[\r\n]+/g, ' ');
  const text = `${f.message}\n\n---\nHọ tên: ${f.name}\nLiên hệ: ${f.contact}\nChủ đề: ${topic}`;

  if (mail) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.CONTACT_FROM, to: [env.CONTACT_TO], subject, text, ...(isEmail(f.contact) && { reply_to: f.contact }) }),
    }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
    if (!r.ok) {
      console.error('Resend error', r.status, await r.text());
      return json(502, { error: 'Chưa gửi được lời nhắn. Vui lòng thử lại sau ít phút.' });
    }
  }

  if (tele) {
    const html = `<b>📩 LIÊN HỆ MỚI TỪ WEBSITE</b>\n\n<b>👤 Họ tên:</b> ${escapeHtml(f.name)}\n<b>📧 Liên hệ:</b> ${escapeHtml(f.contact)}\n` +
      `<b>🏷 Chủ đề:</b> ${escapeHtml(topic)}\n<b>💬 Nội dung:</b>\n${escapeHtml(f.message.slice(0, 3500))}`; // Telegram caps a message at 4096 chars
    const ok = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: html, parse_mode: 'HTML' }),
    }).then(r => r.json()).then(d => d.ok === true).catch(() => false);
    if (!ok) {
      console.error('Telegram notify failed');
      if (!mail) return json(502, { error: 'Chưa gửi được lời nhắn. Vui lòng thử lại sau ít phút.' }); // email already went out otherwise
    }
  }

  return json(200, { success: true });
}

// Telegram HTML mode: escape <, >, & typed by the visitor
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
