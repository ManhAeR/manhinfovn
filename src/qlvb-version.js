// {phien-ban-qlvb} in any text of the content becomes the version of the document software, the released one:
// phien-ban.json is the file the software reads to find an update, so the site names the version its button downloads (kept for 5 minutes).
import { renderHtml, QLVB_TOKEN } from './render/page.js';

const SOURCE = 'https://github.com/ManhAeR/cac-du-an-cua-toi/releases/download/qlvb-moi-nhat/phien-ban.json';

async function qlvbVersion() {
  try {
    const res = await fetch(SOURCE, { signal: AbortSignal.timeout(2000), cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 300, '300-599': 30 } } });
    const m = res.ok && /"phienBan":\s*"(\d+\.\d+\.\d+)"/.exec(atob((await res.json())?.noiDung ?? '')); // base64 of a JSON text
    if (m) return m[1];
    console.error('qlvb version: no version in the answer, status', res.status);
  } catch (err) { console.error('qlvb version: GitHub not reached', String(err)); }
  return undefined; // renderHtml then writes its plain words
}

// "© 2026" in the content follows the year in Viet Nam, so nobody has to change it every January
export function thisYear(html, now = Date.now()) {
  const year = new Date(now + 7 * 3600e3).getUTCFullYear();
  return html.replace(/© (20\d\d)\b/g, (m, y) => (+y < year ? '© ' + year : m));
}

// renderHtml for the Worker; only a page that names the version waits for GitHub
export async function renderPage(html, route, data) {
  const out = renderHtml(html, route, data, QLVB_TOKEN);
  return thisYear(out.includes(QLVB_TOKEN) ? renderHtml(html, route, data, await qlvbVersion()) : out);
}
