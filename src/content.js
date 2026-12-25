// Content shown on the site: the saved copy in KV (binding CONTENT, key "content": { version, savedAt, data }) when it reads
// and looks right, otherwise content/default.json bundled with the Worker. A broken save never blanks the site.
import DEFAULT from '../content/default.json' with { type: 'json' };
import { fillPages } from '../public/js/admin-lib.js';

export { DEFAULT };
export const SECTION_KEYS = ['gioi-thieu', 'nang-luc', 'hanh-trinh', 'du-an', 'dich-vu', 'ghi-chu', 'lien-he'];

export function isContent(d) {
  if (!d || typeof d !== 'object') return false;
  const s = d.site, p = d.pages;
  if (!s || !s.header || !Array.isArray(s.header.nav) || !Array.isArray(s.tools) || !p || typeof p !== 'object') return false;
  if (!p.home || !p['404']) return false;
  return SECTION_KEYS.every((k) => p[k] && Array.isArray(p[k].blocks));
}

export async function loadContent(env) {
  if (!env || !env.CONTENT) return DEFAULT;
  try {
    const saved = await env.CONTENT.get('content', 'json');
    return saved && isContent(saved.data) ? fillPages(saved.data, DEFAULT) : DEFAULT;
  } catch (err) {
    // the saved bank account is unknown now, and the one in default.json may be out of date: show none (renderCoffee)
    console.error('content: KV read failed, using default.json without the coffee part', String(err));
    return { ...DEFAULT, site: { ...DEFAULT.site, coffee: null } };
  }
}
