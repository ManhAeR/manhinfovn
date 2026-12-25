// Text helpers for pages built from content/default.json (or KV). Every text from the data goes through esc() or rich().
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// plain text with **bold** and line breaks, nothing else; tag: the element **…** becomes (some pages use a styled <span>)
export function rich(s, { strong, tag = 'strong' } = {}) {
  const open = strong ? `<${tag} class="${esc(strong)}">` : `<${tag}>`;
  return esc(s).replace(/\*\*(.+?)\*\*/g, `${open}$1</${tag}>`).replace(/\r?\n/g, '<br>');
}

// a path on this site ("//host" and "/\host" are other sites)
export const inSite = (href) => /^\/(?![/\\])/.test(String(href ?? ''));

// links from the data: https, mailto, #anchor or a path on this site
export const safeHref = (s) => {
  const v = String(s ?? '');
  return /^(https:\/\/|mailto:|#)/.test(v) || inSite(v) ? v : '#';
};

// JSON inside <script type="application/json">: <, >, & and the two JS line separators can never end the tag or open a comment
export const jsonScript = (id, obj) =>
  `<script type="application/json" id="${esc(id)}">${JSON.stringify(obj).replace(/[<>&\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))}</script>`;

// a value looked up by a name from the data: own keys only, so "constructor" or "__proto__" find nothing
export const own = (obj, key) => (Object.hasOwn(obj, String(key)) ? obj[key] : undefined);

export const cls = (...parts) => parts.filter(Boolean).join(' ');
