// Messages to the owner's Telegram (contact form, admin saves). Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (see src/index.js).
// tolerate the usual paste mistakes: spaces/newlines around the value, or a leading "bot"
export function telegramConfig(env) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim().replace(/^bot/i, '');
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim();
  return /^\d+:[\w-]+$/.test(token) && chatId ? { token, chatId } : null;
}

// plain text, no parse_mode: the text is sent as is. chat: another chat than the owner's own. Never throws: { ok, error_code, description } as Telegram answers.
export async function sendTelegram(env, text, chat) {
  const cfg = telegramConfig(env);
  if (!cfg) return { ok: false, error_code: 0, description: 'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing or malformed' };
  try {
    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat || cfg.chatId, text }),
      signal: AbortSignal.timeout(8000), // Telegram hanging: answer instead of spinning until the Worker times out
    });
    return await res.json();
  } catch (err) {
    return { ok: false, error_code: 0, description: String(err) };
  }
}
