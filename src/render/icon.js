import { esc, own } from './util.js';
import { SVGS, svgIcon } from './svgs.js';

// "svg:<name>" → the site's own drawing; anything else is a Lucide name, drawn by js/vendor/lucide.min.js
export function icon(name, className) {
  const n = String(name || '');
  if (n.startsWith('svg:')) return own(SVGS, n.slice(4)) ? svgIcon(n.slice(4), className) : '';
  return n ? `<i data-lucide="${esc(n)}" class="${esc(className)}"></i>` : '';
}
