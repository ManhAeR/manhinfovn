// The admin page builds its forms from schema(); shapeProblems() is the check that saved content matches it.
// Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT } from '../src/content.js';
import { BLOCK_TYPES } from '../src/render/blocks.js';
import { schema, shapeProblems, LABELS, SITE_FIELDS } from '../src/admin/schema.js';
import ICON_NAMES from '../src/render/icon-names.json' with { type: 'json' };

test('the default content has the shape the fields describe', () => {
  assert.deepEqual(shapeProblems(DEFAULT), []);
});

test('an undeclared key or a wrong kind in the site parts is found', () => {
  const d = structuredClone(DEFAULT);
  d.site.footer.la = 'x';
  d.site.tools[0].hidden = 'false';
  d.pages['du-an'].meta.extra = 1;
  const p = shapeProblems(d);
  assert.ok(p.includes('footer.la: no field'), p.join('\n'));
  assert.ok(p.some((x) => x.includes('tools[].hidden: bool but string')), p.join('\n'));
  assert.ok(p.some((x) => x.includes('meta.extra: no field')), p.join('\n'));
});

test('the titles panel lists every page once, with only the fields its head carries', () => {
  const { titles } = schema();
  assert.deepEqual(titles.map((x) => x.page).sort(), Object.keys(DEFAULT.pages).sort());
  const fields = Object.fromEntries(titles.map((x) => [x.page, x.fields.map((f) => f.name)]));
  assert.deepEqual(fields.home, ['title', 'description', 'image', 'imageAlt', 'siteName']);
  assert.deepEqual(fields['404'], ['title']);
  assert.deepEqual(fields['gioi-thieu'], ['title']);
  assert.deepEqual(fields['du-an'], ['title', 'description', 'image', 'imageAlt']);
  assert.deepEqual(fields['pdf-pro'], ['title', 'description', 'image', 'imageAlt']);
  assert.ok(titles.every((x) => x.path.startsWith('/')));
});

test('schema() is plain JSON and lists every block type', () => {
  const s = schema();
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  assert.deepEqual(Object.keys(s.blocks), Object.keys(BLOCK_TYPES));
  assert.deepEqual(s.choices.widths, [4, 5, 6, 7, 8, 12]);
  assert.deepEqual(s.choices.oneAPage, ['projects', 'articles', 'contactForm', 'faq']);
  assert.ok(s.choices.icons.includes('house') && s.choices.svgIcons.includes('svg:studio'));
});

test('every field has a Vietnamese label', () => {
  const missing = [];
  const walk = (fields, where) => fields.forEach((f) => {
    if (f.name && !(f.label || LABELS[f.name])) missing.push(`${where}.${f.name}`);
    if (f.fields) walk(f.fields, `${where}.${f.name}`);
  });
  for (const [t, v] of Object.entries(BLOCK_TYPES)) walk(v.fields, t);
  for (const [k, v] of Object.entries(SITE_FIELDS)) walk(v, k);
  assert.deepEqual(missing, []);
});

test('icon-names.json lists exactly the icons bundled in lucide.min.js', () => {
  const src = readFileSync(new URL('../public/js/vendor/lucide.min.js', import.meta.url), 'utf8');
  const bundled = Object.keys(JSON.parse(src.match(/const icons = (\{.*?\});\r?\n/s)[1])).sort();
  const pascal = (n) => n.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  assert.deepEqual(ICON_NAMES.map(pascal).sort(), bundled);
});

test('schema() carries a preview for every hand-drawn icon and every picture', () => {
  const { choices, previews } = schema();
  for (const n of choices.svgIcons) assert.ok(previews.svgIcons[n].includes('<'), n);
  for (const n of choices.illustrations) assert.ok(previews.illustrations[n].svg.includes('<svg'), n);
  for (const n of choices.accents) assert.match(previews.accents[n].bullet, new RegExp(`^bg-${n}-`), n);
});
