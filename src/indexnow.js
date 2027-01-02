// Tells the search engines of IndexNow (Bing, Yandex, Seznam…; Google takes no part) about each article in the minute it shows. Called by
// the scheduled run of every minute, which also catches the ones planned for a time. The key is public by design: the engines read it at
// /<KEY>.txt (public/), which proves that the address is ours.
import { shownBetween } from './news/store.js';

const HOST = 'manh.info.vn', MIN = 60e3;
export const KEY = '2dd68cf3c82c54f679e8534c7c15dc51';

// now: the time of the scheduled run, in ms. A run that was missed is not made up for: the sitemap has the article too
export async function announce(env, now) {
  const end = Math.floor(now / MIN) * MIN, slugs = await shownBetween(env.NEWS, new Date(end - MIN).toISOString(), new Date(end).toISOString());
  if (!slugs.length) return;
  const body = JSON.stringify({ host: HOST, key: KEY, urlList: slugs.map((s) => `https://${HOST}/tin/${s}`) });
  try {
    const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body, signal: AbortSignal.timeout(10e3) });
    if (!r.ok) console.error('indexnow: refused', r.status, slugs.join(' '));
  } catch (err) { console.error('indexnow: not sent', String(err)); }
}
