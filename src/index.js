async function handleContactForm(request, env) {
  try {
    const body = await request.json();
    // Hỗ trợ linh hoạt cả tên biến contact hoặc email, topic hoặc subject
    const name = body.name;
    const contact = body.contact || body.email;
    const topic = body.topic || body.subject || 'Không chọn chủ đề';
    const message = body.message;

    if (!name || !contact || !message) {
      return new Response(JSON.stringify({ error: 'Vui lòng điền đầy đủ thông tin.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const text = `<b>📩 LIÊN HỆ MỚI TỪ MANH.INFO.VN</b>\n\n` +
                 `<b>👤 Họ tên:</b> ${escapeHtml(name)}\n` +
                 `<b>📞 Liên hệ (Email/SĐT):</b> ${escapeHtml(contact)}\n` +
                 `<b>📌 Chủ đề:</b> ${escapeHtml(topic)}\n` +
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
