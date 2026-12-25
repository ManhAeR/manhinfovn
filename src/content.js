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

// a saved copy exists but cannot be used: its bank account is unknown and the one in default.json may be out of date, so show none (renderCoffee)
const withoutAccount = () => ({ ...DEFAULT, site: { ...DEFAULT.site, coffee: null } });

export async function loadContent(env) {
  if (!env || !env.CONTENT) return DEFAULT;
  try {
    const saved = await env.CONTENT.get('content', 'json');
    if (!saved) return DEFAULT;
    if (isContent(saved.data)) return fillPages(saved.data, DEFAULT);
    console.error('content: the saved copy lacks a main part, using default.json without the coffee part');
    return withoutAccount();
  } catch (err) {
    console.error('content: KV read failed, using default.json without the coffee part', String(err));
    return withoutAccount();
  }
}
