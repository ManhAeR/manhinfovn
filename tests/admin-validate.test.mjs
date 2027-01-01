// validate(): the rules a save must pass (src/admin/validate.js). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT } from '../src/content.js';
import { SHOWN } from './fixtures/fake-env.mjs';
import { validate, framePaths } from '../src/admin/validate.js';

const bad = (change) => { const d = structuredClone(DEFAULT); change(d); return validate(d); };
const at = (problems, path) => assert.ok(problems.some((p) => p.path === path && p.msg), `${path} not in ${JSON.stringify(problems)}`);

test('the default content passes', () => {
  assert.deepEqual(validate(DEFAULT), []);
});

test('content without the main parts is one problem', () => {
  assert.deepEqual(validate({ site: {} }).map((p) => p.path), ['']);
  assert.equal(validate(null).length, 1);
});

test('links: only https, mailto, # and in-site paths', () => {
  at(bad((d) => { d.pages['gioi-thieu'].blocks[0].buttons[0].href = 'javascript:alert(1)'; }), 'pages.gioi-thieu.blocks.0.buttons.0.href');
  at(bad((d) => { d.site.footer.website = '//evil.com'; }), 'site.footer.website');
  assert.deepEqual(bad((d) => { d.site.footer.github = ''; }), []);
});

test('tools: key rules, how they open', () => {
  at(bad((d) => { d.site.tools[0].key = 'du-an'; }), 'site.tools.0.key');
  at(bad((d) => { d.site.tools[0].key = 'top'; }), 'site.tools.0.key');
  at(bad((d) => { d.site.tools[1].key = d.site.tools[0].key; }), 'site.tools.1.key');
  at(bad((d) => { d.site.tools[0].key = 'Studio Ảnh'; }), 'site.tools.0.key');
  at(bad((d) => { d.site.tools[0].href = 'https://example.com'; }), 'site.tools.0.href');
  at(bad((d) => { d.site.tools[0].open = 'popup'; }), 'site.tools.0.open');
  assert.deepEqual(bad((d) => { d.site.tools[0].open = 'tab'; d.site.tools[0].href = 'https://example.com'; }), []);
});

test('blocks: one projects/articles/contactForm/faq a page, unique ids and keys, known widths', () => {
  at(bad((d) => { const b = d.pages['lien-he'].blocks; b.push({ ...structuredClone(b.find((x) => x.type === 'faq')), id: 'faq-2' }); }), 'pages.lien-he.blocks');
  at(bad((d) => { const b = d.pages['gioi-thieu'].blocks; b[2].id = b[0].id; }), 'pages.gioi-thieu.blocks.2.id');
  at(bad((d) => { const it = d.pages['du-an'].blocks.find((x) => x.type === 'projects').items; it[1].key = it[0].key; }), `pages.du-an.blocks.${DEFAULT.pages['du-an'].blocks.findIndex((x) => x.type === 'projects')}.items.1.key`);
  at(bad((d) => { d.pages['gioi-thieu'].blocks[0].width = 9; }), 'pages.gioi-thieu.blocks.0.width');
  at(bad((d) => { d.pages['gioi-thieu'].blocks[1].blocks[0].icon = 'khong-co'; }), 'pages.gioi-thieu.blocks.1.blocks.0.icon');
});

test('how a block looks and where a button opens: only the listed choices, older blank ones still pass', () => {
  const metrics = DEFAULT.pages['nang-luc'].blocks.findIndex((b) => b.type === 'metrics'), cards = DEFAULT.pages['dich-vu'].blocks.findIndex((b) => b.type === 'cards');
  at(bad((d) => { d.pages['nang-luc'].blocks[metrics].layout = 'cards '; }), `pages.nang-luc.blocks.${metrics}.layout`);
  at(bad((d) => { d.pages['dich-vu'].blocks[cards].layout = 'offer'; }), `pages.dich-vu.blocks.${cards}.layout`);
  at(bad((d) => { d.pages['gioi-thieu'].blocks[0].buttons[1].target = '_top'; }), 'pages.gioi-thieu.blocks.0.buttons.1.target');
  assert.deepEqual(bad((d) => { d.pages['nang-luc'].blocks[metrics].layout = ''; d.pages['dich-vu'].blocks[cards].layout = ''; d.pages['gioi-thieu'].blocks[0].buttons[1].target = ''; }), []);
});

test('fields: icon, length, menu, coffee', () => {
  at(bad((d) => { d.site.header.toolsMenu.icon = 'khong-co'; }), 'site.header.toolsMenu.icon');
  at(bad((d) => { d.pages['du-an'].meta.title = 'x'.repeat(81); }), 'pages.du-an.meta.title');
  assert.deepEqual(bad((d) => { d.pages['du-an'].meta.title = 'x'.repeat(80); }), []);
  at(bad((d) => { d.pages['pdf-pro'].meta.title = ''; }), 'pages.pdf-pro.meta.title');
  at(bad((d) => { d.pages['du-an'].meta.description = 'x'.repeat(201); }), 'pages.du-an.meta.description');
  at(bad((d) => { d.site.header.nav = d.site.header.nav.filter((n) => n.key !== 'lien-he'); }), 'site.header.nav');
  at(bad((d) => { d.site.coffee.account = '09abc'; }), 'site.coffee.account');
  at(bad((d) => { d.site.coffee.price = 0; }), 'site.coffee.price');
  at(bad((d) => { d.site.coffee.cups = [1, 2.5]; }), 'site.coffee.cups');
  at(bad((d) => { d.site.footer.la = 'x'; }), '');
});

test('every page needs a title', () => {
  at(bad((d) => { d.pages['du-an'].meta.title = '   '; }), 'pages.du-an.meta.title');
  at(bad((d) => { d.pages.home.meta.title = ''; }), 'pages.home.meta.title');
  at(bad((d) => { d.pages['404'].meta.title = ''; }), 'pages.404.meta.title');
});

test('a project group must be one of the filters of its block', () => {
  const i = DEFAULT.pages['du-an'].blocks.findIndex((x) => x.type === 'projects');
  at(bad((d) => { d.pages['du-an'].blocks[i].items[0].category = 'webap'; }), `pages.du-an.blocks.${i}.items.0.category`);
  at(bad((d) => { const b = d.pages['du-an'].blocks[i]; b.filters = b.filters.filter((f) => f.key !== 'webapp'); }), `pages.du-an.blocks.${i}.items.0.category`);
});

test('markup typed into a text is not a problem: the pages escape it', () => {
  assert.deepEqual(bad((d) => { d.site.header.tagline = '<script>alert(1)</script>'; }), []);
});

test('framePaths lists the shown tools that open in the frame', () => {
  assert.deepEqual(framePaths(SHOWN).map((x) => x.href), ['/tools/studio-xu-ly-anh-pro/', '/tools/pdf-pro/', '/tools/tien-ich-tra-cuu-vbhc/', '/tools/ho-tro-tai/', '/tools/doc-van-ban/', '/tools/tao-ma-qr/']);
  assert.equal(framePaths(SHOWN)[2].path, 'site.tools.2.href');
  const d = structuredClone(SHOWN); d.site.tools[0].hidden = true;
  assert.equal(framePaths(d).length, 5);
});

test('redirects: old → new codes of the home address, never to itself', () => {
  assert.deepEqual(validate({ ...structuredClone(DEFAULT), redirects: { 'pdf-cu': 'pdf-pro', 'du-an/cu': 'du-an/studio' } }), []);
  at(validate({ ...structuredClone(DEFAULT), redirects: { 'A b': 'x' } }), 'redirects.A b');
  at(validate({ ...structuredClone(DEFAULT), redirects: { x: 'x' } }), 'redirects.x');
  at(validate({ ...structuredClone(DEFAULT), redirects: { x: 'a/b/c' } }), 'redirects.x');
  at(validate({ ...structuredClone(DEFAULT), redirects: ['x'] }), 'redirects');
  at(validate({ ...structuredClone(DEFAULT), redirects: Object.fromEntries(Array.from({ length: 201 }, (_, i) => ['m' + i, 'n'])) }), 'redirects');
});

test('redirects: never from a code in use, never to another old code', () => {
  const r = (redirects) => validate({ ...structuredClone(DEFAULT), redirects });
  at(r({ 'pdf-pro': 'studio' }), 'redirects.pdf-pro');
  at(r({ 'du-an/studio': 'du-an/x' }), 'redirects.du-an/studio');
  at(r({ 'du-an': 'x' }), 'redirects.du-an');
  at(r({ a: 'b', b: 'a' }), 'redirects.a');
});

test('email and tool address must be usable', () => {
  at(bad((d) => { d.site.footer.email = 'a b"><x'; }), 'site.footer.email');
  assert.deepEqual(bad((d) => { d.site.footer.email = 'contact@manh.info.vn'; }), []);
  at(bad((d) => { d.site.tools[0].open = 'tab'; delete d.site.tools[0].href; }), 'site.tools.0.href');
  at(bad((d) => { d.site.tools[0].href = ''; }), 'site.tools.0.href');
});

test('content the pages cannot be built from is refused, never thrown on', () => {
  for (const cut of [(d) => { delete d.site.coffee.cups; }, (d) => { delete d.site.coffee.labels; }, (d) => { delete d.site.header.toolsMenu; }, (d) => { delete d.site.coffee; }, (d) => { delete d.pages['du-an'].meta; }]) {
    assert.ok(bad(cut).length > 0, String(cut));
  }
});

test('a project code cannot be the name of a built-in property', () => {
  const i = DEFAULT.pages['du-an'].blocks.findIndex((x) => x.type === 'projects');
  at(bad((d) => { d.pages['du-an'].blocks[i].items[0].key = '__proto__'; }), `pages.du-an.blocks.${i}.items.0.key`);
});

test('framePaths also lists the template files of this site, also inside a stack, never hidden ones or other sites', () => {
  const d = structuredClone(SHOWN), page = d.pages['dich-vu'];
  const i = page.blocks.findIndex((b) => b.type === 'resources'), b = page.blocks[i];
  b.items[0].file = '/mau-bieu/a.xlsx'; b.items[1].file = 'https://example.com/b.xlsx'; b.items[2].file = '/mau-bieu/c.pdf'; b.items[2].hidden = true;
  const files = () => framePaths(d).filter((x) => x.file);
  assert.deepEqual(files(), [{ path: `pages.dich-vu.blocks.${i}.items.0.file`, href: '/mau-bieu/a.xlsx', file: true }]);
  assert.deepEqual(validate(d), []);
  b.hidden = true;
  assert.deepEqual(files(), []);
  b.items[0].file = 'javascript:alert(1)';
  at(validate(d), `pages.dich-vu.blocks.${i}.items.0.file`);
});

test('texts of the software pages and share pictures: wrong values are named by their path', () => {
  at(bad((d) => { d.pages['update-qlvb'].text.points.items[0].icon = 'khong-co'; }), 'pages.update-qlvb.text.points.items.0.icon');
  at(bad((d) => { d.pages.video.text.hero.la = 'x'; }), '');
  at(bad((d) => { d.pages.video.text.how.steps = 'x'; }), '');
  at(bad((d) => { d.pages['du-an'].meta.image = 'https://evil.vn/a.jpg'; }), 'pages.du-an.meta.image');
  assert.deepEqual(bad((d) => { d.pages['du-an'].meta.image = '/tep/anh-moi-12ab34cd.jpg'; d.pages.home.meta.image = '/og/og-pdf.jpg'; }), []);
});
