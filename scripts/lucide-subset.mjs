// Builds public/js/vendor/lucide.min.js with only the icons the site uses (the full bundle is ~530 KB, ~120 KB compressed).
// Source: scripts/lucide-full.min.js (lucide v1.94.0, ISC). Run again after adding an icon: node scripts/lucide-subset.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pub = join(root, 'public');
const full = readFileSync(join(root, 'scripts/lucide-full.min.js'), 'utf8');
const box = { exports: {} };
vm.runInNewContext(full, { exports: box.exports, module: box });
const { icons } = box.exports;

// same name rule as lucide: "bar-chart-3" → "BarChart3"
const pascal = (s) => { let h = '', up = false; for (const d of s) { if (d === '-' || d === '_' || d <= ' ') { up = h.length > 0; continue; } h += h.length === 0 ? d.toLowerCase() : up ? d.toUpperCase() : d; up = false; } return h.charAt(0).toUpperCase() + h.slice(1); };

export function usedIconNames() {
  const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'vendor' ? [] : files(join(dir, e.name))) : /\.(html|js)$/.test(e.name) ? [join(dir, e.name)] : []);
  const names = new Set();
  for (const f of files(pub)) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/data-lucide="([a-z0-9-]+)"|'data-lucide',\s*'([a-z0-9-]+)'|\bic\('([a-z0-9-]+)'/g)) names.add(m[1] || m[2] || m[3]); // ic(): js/admin.js
  }
  return [...names].sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // icons offered once in the admin page stay offered: saved content may use them
  const offered = join(root, 'src/render/icon-names.json');
  let kept = [];
  try { kept = JSON.parse(readFileSync(offered, 'utf8')); } catch { /* first run */ }
  const names = [...new Set([...usedIconNames(), ...kept])].sort();
  const missing = names.filter(n => !icons[pascal(n)]);
  if (missing.length) { console.error('Không có trong lucide:', missing.join(', ')); process.exit(1); }
  const pick = Object.fromEntries(names.map(n => [pascal(n), icons[pascal(n)]]));
  const out = `/**
 * @license lucide v1.94.0 - ISC (only the ${names.length} icons this site uses)
 * Made by scripts/lucide-subset.mjs from scripts/lucide-full.min.js: run it again after adding an icon.
 */
(function () {
  'use strict';
  const DEF = { xmlns: 'http://www.w3.org/2000/svg', width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const icons = ${JSON.stringify(pick)};
  const pascal = ${pascal.toString()};
  const node = (tag, attrs, kids) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs).forEach(k => el.setAttribute(k, String(attrs[k])));
    (kids || []).forEach(([t, a]) => el.appendChild(node(t, a)));
    return el;
  };
  // same output as lucide's createIcons: the <i data-lucide> keeps its attributes and classes on the new <svg>
  function createIcons() {
    document.querySelectorAll('[data-lucide]').forEach(t => {
      const name = t.getAttribute('data-lucide'), kids = icons[pascal(name)];
      if (!kids) return console.warn(t.outerHTML + ' icon name was not found in the provided icons object.');
      const own = Array.from(t.attributes).reduce((o, a) => (o[a.name] = a.value, o), {});
      const labelled = Object.keys(own).some(k => k.startsWith('aria-') || k === 'role' || k === 'title');
      const cls = [...new Set(['lucide', 'lucide-' + name, ...(own.class || '').split(/\\s+/)].filter(Boolean))].join(' ');
      const svg = node('svg', { ...DEF, 'data-lucide': name, ...(labelled ? {} : { 'aria-hidden': 'true' }), ...own, class: cls }, kids);
      t.parentNode?.replaceChild(svg, t);
    });
  }
  window.lucide = { createIcons, icons };
})();
`;
  writeFileSync(join(pub, 'js/vendor/lucide.min.js'), out);
  writeFileSync(offered, JSON.stringify(names, null, 1) + '\n'); // the icon list of the admin page (src/admin/schema.js)
  console.log(`${names.length} icons, ${(out.length / 1024).toFixed(1)} KB`);
}
