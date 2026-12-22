// public/js/vendor/lucide.min.js holds only the icons the site uses: a new icon needs `node scripts/lucide-subset.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { usedIconNames } from '../scripts/lucide-subset.mjs';

test('every data-lucide icon in the pages is in the icon file, and it draws like lucide does', () => {
  const made = [];
  const el = (tag) => ({ tag, attrs: {}, kids: [], setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.kids.push(c); } });
  const old = { attributes: [{ name: 'data-lucide', value: 'arrow-right' }, { name: 'class', value: 'w-4 h-4' }], getAttribute: () => 'arrow-right', parentNode: { replaceChild: (n) => made.push(n) } };
  const window = {};
  const document = { createElementNS: (_, tag) => el(tag), querySelectorAll: () => [old] };
  vm.runInNewContext(readFileSync(new URL('../public/js/vendor/lucide.min.js', import.meta.url), 'utf8'), { window, document, console });
  const pascal = (n) => n.split('-').map(p => p[0].toUpperCase() + p.slice(1)).join('');
  const missing = usedIconNames().filter(n => !window.lucide.icons[pascal(n)]);
  assert.deepEqual(missing, [], 'run: node scripts/lucide-subset.mjs');
  window.lucide.createIcons();
  assert.equal(made[0].tag, 'svg');
  assert.equal(made[0].attrs.class, 'lucide lucide-arrow-right w-4 h-4');
  assert.equal(made[0].attrs['aria-hidden'], 'true');
  assert.ok(made[0].kids.length > 0);
});
