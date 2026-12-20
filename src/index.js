export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 1. Xử lý API gửi form liên hệ
    if (url.pathname === '/api/contact' && request.method === 'POST') {
      return handleContactForm(request, env);
    }

    // 2. Phục vụ các file giao diện tĩnh trong thư mục public/
    return env.ASSETS.fetch(request);
  }
};

async function handleContactForm(request, env) {
  try {
    const body = await request.json();
    const { name, email, message } = body;

    if (!name || !email || !message) {
      return new Response(JSON.stringify({ error: 'Vui lòng điền đầy đủ thông tin.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const text = `<b>📩 LIÊN HỆ MỚI TỪ WEBSITE</b>\n\n` +
                 `<b>👤 Họ tên:</b> ${escapeHtml(name)}\n` +
                 `<b>📧 Email:</b> ${escapeHtml(email)}\n` +
                 `<b>💬 Nội dung:</b>\n${escapeHtml(message)}`;

    const telegramUrl = `https://telegram.org{env.TELEGRAM_BOT_TOKEN}/sendMessage`;
    const tgResponse = await fetch(telegramUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text: text,
        parse_mode: 'HTML'
      })
    });

    const tgResult = await tgResponse.json();
    if (!tgResult.ok) {
      throw new Error(tgResult.description || 'Lỗi từ máy chủ Telegram');
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
