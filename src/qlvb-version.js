// {phien-ban-qlvb} in any text of the content becomes the version of the document software, read from its source on GitHub:
// a commit there raises the number, so a push is enough for the site to follow (GitHub and Cloudflare each keep a copy for 5 minutes).
import { renderHtml, QLVB_TOKEN } from './render/page.js';

const SOURCE = 'https://raw.githubusercontent.com/ManhAeR/cac-du-an-cua-toi/main/quan-ly-van-ban-den/src/PhienBan.cs';

async function qlvbVersion() {
  try {
    const res = await fetch(SOURCE, { signal: AbortSignal.timeout(2000), cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 300, '300-599': 30 } } });
    const m = res.ok && /AssemblyVersion\("(\d+\.\d+\.\d+)"\)/.exec(await res.text());
    if (m) return m[1];
    console.error('qlvb version: no version in the answer, status', res.status);
  } catch (err) { console.error('qlvb version: GitHub not reached', String(err)); }
  return undefined; // renderHtml then writes its plain words
}

// renderHtml for the Worker; only a page that names the version waits for GitHub
export async function renderPage(html, route, data) {
  const out = renderHtml(html, route, data, QLVB_TOKEN);
  return out.includes(QLVB_TOKEN) ? renderHtml(html, route, data, await qlvbVersion()) : out;
}
