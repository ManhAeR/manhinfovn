// The watch over the owner's machine. It sends POST /api/nhip every minute (dang_web.py --nhip, with the key of /api/tin); when nothing has
// come for QUIET, the scheduled run of every minute (triggers in wrangler.jsonc) tells the Telegram group. The machine itself
// tells when it is back: it knows whether it was off or only without a network.
import { json, keyOk } from './news/api.js';
import { sendTelegram } from './telegram.js';

const QUIET = 5 * 60e3, MAX_BODY = 1000;
const down = (err) => { console.error('heartbeat: database failed', String(err)); return json(503, { error: 'Kho dữ liệu đang gián đoạn.' }); };

export async function handleHeartbeat(request, env) {
  if (!(await keyOk(request, env.NEWS_PUBLISH_TOKEN)) && !(await keyOk(request, env.NEWS_TOKEN))) return json(401, { error: 'Khóa không đúng.' });
  if (request.method !== 'POST') return json(405, { error: 'Không hỗ trợ.' });
  let body;
  if (+(request.headers.get('Content-Length') || 0) <= MAX_BODY) try { body = JSON.parse(await request.text()); } catch { /* below */ }
  const chat = body?.chat ?? '';
  if (!body || typeof chat !== 'string' || !/^(-?\d{1,20})?$/.test(chat)) return json(400, { error: 'Yêu cầu không hợp lệ.' });
  try {
    const before = await env.NEWS.prepare('SELECT chat FROM heartbeat WHERE id = 1').first();
    // a group not seen before is greeted: the owner sees that the watch works, and where it will write
    const group = !!chat && (before?.chat === chat || (!body.off && (await sendTelegram(env, '👀 Website bắt đầu canh máy chạy trợ lý AI. Mất tín hiệu quá 5 phút thì mình báo vào đây.', chat)).ok));
    await env.NEWS.prepare('INSERT INTO heartbeat (id, seen_at, state, chat) VALUES (1, ?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET seen_at = ?1, state = ?2, chat = ?3')
      .bind(new Date().toISOString(), body.off ? 'off' : 'on', group ? chat : '').run();
    return json(200, { ok: true, group });
  } catch (err) { return down(err); }
}

// now: the time of the scheduled run, in ms
export async function watch(env, now) {
  const row = await env.NEWS.prepare("SELECT seen_at, chat FROM heartbeat WHERE id = 1 AND state = 'on' AND seen_at < ?").bind(new Date(now - QUIET).toISOString()).first();
  if (!row) return;
  // marked before it is sent, so two runs at the same moment send one message; a signal that came in between keeps its 'on'
  const mark = (to, from) => env.NEWS.prepare('UPDATE heartbeat SET state = ? WHERE id = 1 AND state = ? AND seen_at = ?').bind(to, from, row.seen_at).run();
  if (!(await mark('told', 'on')).meta.changes) return;
  const vn = new Date(Date.parse(row.seen_at) + 7 * 3600e3).toISOString();
  const text = `🔴 MÁY CHẠY TRỢ LÝ AI MẤT KẾT NỐI\n\nKhông còn tín hiệu từ ${vn.slice(11, 16)} ngày ${vn.slice(8, 10)}/${vn.slice(5, 7)}. Có thể máy tắt, mất điện, ngủ hoặc mất mạng.\nCó lại tín hiệu thì trợ lý tự nhắn vào nhóm.`;
  if (row.chat && (await sendTelegram(env, text, row.chat)).ok) return;
  const own = await sendTelegram(env, text);
  if (own.ok) return;
  console.error('heartbeat: Telegram not sent', own.error_code, own.description);
  await mark('on', 'told'); // tried again at the next run
}
