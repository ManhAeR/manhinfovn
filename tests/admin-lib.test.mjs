// Pure helpers of the admin page, shared with the Worker (public/js/admin-lib.js). Run: node --test tests/
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT } from '../src/content.js';
import { SHOWN } from './fixtures/fake-env.mjs';
import { diffContent, looksLikeContent, findText, replaceText, fillPages, leftDrafts, moveTo, matchFields } from '../public/js/admin-lib.js';
import { validate } from '../src/admin/validate.js';

test('a moved block is one move, not a change of every field', () => {
  const a = { blocks: [{ id: 'x', t: 1 }, { id: 'y', t: 2 }] }, b = { blocks: [{ id: 'y', t: 2 }, { id: 'x', t: 1 }] };
  assert.deepEqual(diffContent(a, b), [{ path: 'blocks', kind: 'move' }]);
});

test('an added and a removed item are named once each', () => {
  const a = { items: [{ key: 'a', v: 1 }, { key: 'b', v: 2 }] }, b = { items: [{ key: 'c', v: 3 }, { key: 'a', v: 9 }] };
  assert.deepEqual(diffContent(a, b).map((d) => [d.kind, d.path]), [['edit', 'items.1.v'], ['add', 'items.0'], ['remove', 'items.1']]);
  assert.deepEqual(diffContent(a, b)[1].after, { key: 'c', v: 3 });
  assert.deepEqual(diffContent(a, b)[2].before, { key: 'b', v: 2 });
});

test('lists without keys compare by place; same content gives nothing', () => {
  assert.deepEqual(diffContent({ l: ['a', 'b'] }, { l: ['a', 'c'] }), [{ path: 'l.1', kind: 'edit', before: 'b', after: 'c' }]);
  assert.deepEqual(diffContent({ l: [{ key: 'a' }, { key: 'a' }] }, { l: [{ key: 'a' }, { key: 'b' }] }).map((d) => d.path), ['l.1.key'], 'duplicate keys: by place');
  assert.deepEqual(diffContent(DEFAULT, structuredClone(DEFAULT)), []);
});

test('a backup must have the parts of the content the site has', () => {
  assert.equal(looksLikeContent(DEFAULT, DEFAULT), true);
  assert.equal(looksLikeContent(structuredClone(DEFAULT), DEFAULT), true);
  const noPage = structuredClone(DEFAULT); delete noPage.pages['du-an'];
  const objBlocks = structuredClone(DEFAULT); objBlocks.pages['du-an'].blocks = {};
  const noTools = structuredClone(DEFAULT); delete noTools.site.tools;
  for (const x of [noPage, objBlocks, noTools, {}, null, 'text', [], { site: {}, pages: {} }]) assert.equal(looksLikeContent(x, DEFAULT), false, JSON.stringify(x).slice(0, 40));
});

test('find: every match in the text fields, with the words around it; machine fields skipped', () => {
  const d = { version: 'đà', site: { a: 'Đà Nẵng và đà lạt' }, pages: { p: { blocks: [{ id: 'da', type: 'x', key: 'đà', title: 'Đà' }] } } };
  const all = findText(d, 'đà', false);
  assert.deepEqual(all.map((x) => x.path), ['site.a', 'site.a', 'pages.p.blocks.0.title']);
  assert.deepEqual(all[1], { path: 'site.a', before: 'Đà Nẵng và ', match: 'đà', after: ' lạt' });
  assert.equal(findText(d, 'đà', true).length, 1);
  assert.deepEqual(findText(d, '', false), []);
  assert.equal(findText({ site: { a: 'x'.repeat(50) + 'Y' + 'z'.repeat(50) }, pages: {} }, 'y', false)[0].before.length, 30);
});

test('replace: every match in one field, case as asked, $ kept as typed', () => {
  const d = { site: { a: 'Đà Nẵng và đà lạt', b: 'đà' }, pages: {} };
  assert.equal(replaceText(d, 'site.a', 'đà', '$&!', false), 2);
  assert.equal(d.site.a, '$&! Nẵng và $&! lạt');
  assert.equal(d.site.b, 'đà', 'other fields untouched');
  assert.equal(replaceText(d, 'site.b', 'ĐÀ', 'x', true), 0);
  assert.equal(replaceText(d, 'site.b', 'a.', 'x', false), 0, 'the text is not a pattern');
});

test('lists without keys: a button taken out is one remove, not every later button edited', () => {
  const a = { b: [{ label: 'A' }, { label: 'B' }, { label: 'C' }, { label: 'D' }] };
  const b = { b: [{ label: 'A' }, { label: 'C' }, { label: 'D!' }, { label: 'E' }] };
  assert.deepEqual(diffContent(a, b), [
    { path: 'b.1', kind: 'remove', before: { label: 'B' } },
    { path: 'b.2.label', kind: 'edit', before: 'D', after: 'D!' },
    { path: 'b.3', kind: 'add', after: { label: 'E' } },
  ]);
});

test('a code renamed in place is an edit of the code, not a new item', () => {
  const a = { items: [{ key: 'a', v: 1 }, { key: 'b', v: 2 }] }, b = { items: [{ key: 'z', v: 1 }, { key: 'b', v: 2 }] };
  assert.deepEqual(diffContent(a, b), [{ path: 'items.0.key', kind: 'edit', before: 'a', after: 'z' }]);
  const blocks = { blocks: [{ id: 'x', type: 'faq' }] }, other = { blocks: [{ id: 'y', type: 'hero' }] };
  assert.deepEqual(diffContent(blocks, other).map((d) => d.kind), ['add', 'remove'], 'another type of block in the same place is a new block');
});

test('a new group or map shows its fields one by one', () => {
  assert.deepEqual(diffContent({ s: 1 }, { s: 1, redirects: { 'du-an/a': 'du-an/b' } }), [{ path: 'redirects.du-an/a', kind: 'edit', before: undefined, after: 'du-an/b' }]);
  assert.deepEqual(diffContent({ l: [{ k: 1 }] }, {}), [{ path: 'l.0', kind: 'remove', before: { k: 1 } }]);
});

test('a field added or removed is an edit of that field', () => {
  assert.deepEqual(diffContent({ a: 1 }, { a: 1, b: 2 }), [{ path: 'b', kind: 'edit', before: undefined, after: 2 }]);
});

test('redirects: a chain of renames ends at the last code, a rename back drops the loop', async () => {
  const { addRedirect } = await import('../public/js/admin-lib.js');
  const m = {};
  addRedirect(m, 'a', 'b');
  addRedirect(m, 'b', 'c');
  assert.deepEqual(m, { a: 'c', b: 'c' });
  addRedirect(m, 'c', 'a');
  assert.deepEqual(m, { b: 'a', c: 'a' });
  assert.deepEqual(addRedirect({}, 'x', 'x'), {}, 'same code: nothing');
});

test('tools: what points at a tool — cards and buttons, link fields, words', async () => {
  const { toolRefs, pointsToTool } = await import('../public/js/admin-lib.js');
  const pdf = { key: 'pdf-pro', name: 'PDF Pro', href: '/tools/pdf-pro/' };
  for (const href of ['/tools/pdf-pro/', '/tools/pdf-pro', '/tools/pdf-pro/index.html', '/#pdf-pro', '/#pdf-pro/x', '/home#pdf-pro', 'home#pdf-pro', '/home#pdf-pro/x']) assert.ok(pointsToTool(href, pdf), href);
  for (const href of ['/tools/pdf-pro-2/', '/#pdf-pro-2', '/home#pdf-pro-2', '#pdf-pro', '', undefined]) assert.ok(!pointsToTool(href, pdf), String(href));
  const refs = toolRefs(DEFAULT, DEFAULT.site.tools.find((t) => t.key === 'pdf-pro'));
  const of = (kind) => refs.filter((r) => r.kind === kind).map((r) => r.path);
  assert.deepEqual(of('item'), ['site.notFound.buttons.3', 'pages.du-an.blocks.0.items.1']);
  assert.ok(of('text').length > 0 && of('text').every((p) => !p.startsWith('site.tools') && !p.endsWith('.href')));
  assert.deepEqual(toolRefs({ site: { tools: [], x: { text: 'manh.info.vn/#pdf-pro' } }, pages: {} }, pdf), [{ path: 'site.x.text', kind: 'text' }]);
  assert.deepEqual(toolRefs({ site: { tools: [], x: { link: { href: '/#pdf-pro' } } }, pages: {} }, pdf), [{ path: 'site.x.link', kind: 'link' }]);
});

test('tools: a hidden tool takes its cards and buttons off the pages, and only there', async () => {
  const { withoutHiddenTools } = await import('../public/js/admin-lib.js');
  assert.equal(withoutHiddenTools(SHOWN), SHOWN, 'nothing hidden: the same object');
  const d = structuredClone(SHOWN);
  d.site.tools.find((t) => t.key === 'pdf-pro').hidden = true;
  d.site.x = { link: { label: 'Mở', href: '/#pdf-pro' } };
  const shown = withoutHiddenTools(d);
  assert.deepEqual(shown.pages['du-an'].blocks[0].items.map((x) => x.key), ['studio', 'quan-ly-van-ban-den', 'nhac-het-gio', 'videodl', 'portfolio', 'datacleaner', 'doc-van-ban']);
  assert.ok(!shown.site.notFound.buttons.some((b) => b.label === 'PDF Pro'));
  assert.equal(shown.site.x.link, undefined);
  assert.equal(d.pages['du-an'].blocks[0].items.length, 8, 'the saved content is untouched');
  assert.ok(shown.site.tools.some((t) => t.key === 'pdf-pro'), 'the tool itself stays (the menu skips hidden tools)');
});

test('tools: a new code or path of a tool is followed by every link to it', async () => {
  const { retargetTool } = await import('../public/js/admin-lib.js');
  const d = structuredClone(DEFAULT);
  const before = structuredClone(d.site.tools.find((t) => t.key === 'pdf-pro'));
  const after = { ...before, key: 'pdf', href: '/tools/pdf/' };
  d.site.x = { link: { href: '/#pdf-pro/a' } };
  assert.equal(retargetTool(d, before, after), 3);
  assert.equal(d.pages['du-an'].blocks[0].items[1].link.href, '/tools/pdf/');
  assert.equal(d.site.notFound.buttons[3].href, '/tools/pdf/');
  assert.equal(d.site.x.link.href, '/#pdf/a');
  assert.equal(retargetTool(d, after, after), 0);
});

test('tools: a copy of a tool never takes the links of the original', async () => {
  const { retargetTool, withoutHiddenTools } = await import('../public/js/admin-lib.js');
  const d = structuredClone(SHOWN);
  const pdf = d.site.tools.find((t) => t.key === 'pdf-pro');
  const copy = { ...structuredClone(pdf), key: 'pdf-pro-2' };
  d.site.tools.push(copy);
  const links = () => [d.site.notFound.buttons[3].href, d.pages['du-an'].blocks[0].items[1].link.href];
  const before = links();
  copy.href = '/tools/moi/';
  assert.equal(retargetTool(d, { ...copy, href: pdf.href }, copy), 0);
  assert.deepEqual(links(), before);
  copy.href = pdf.href; copy.hidden = true;
  assert.deepEqual(withoutHiddenTools(d).pages, d.pages, 'hiding the copy hides nothing of the original');
  pdf.hidden = true;
  assert.equal(withoutHiddenTools(d).pages['du-an'].blocks[0].items.length, 7, 'both hidden: the cards go');
});

test('find & replace leaves addresses alone and matches both ways of writing a Vietnamese accent', () => {
  const d = { site: { a: { label: 'Studio', href: '/tools/studio/' }, b: 'Hành trình'.normalize('NFD') }, pages: {} };
  assert.deepEqual(findText(d, 'studio', false).map((x) => x.path), ['site.a.label']);
  assert.deepEqual(findText(d, 'Hành', true).map((x) => x.path), ['site.b']);
  assert.equal(findText(d, 'Hành'.normalize('NFD'), true).length, 1);
  assert.equal(replaceText(d, 'site.b', 'Hành', 'Lộ', true), 1);
  assert.equal(d.site.b, 'Lộ trình');
});

test('a backup without a part of the site is not loaded', () => {
  for (const cut of [(d) => { delete d.site.coffee; }, (d) => { d.site.footer = []; }, (d) => { delete d.site.notFound; }]) {
    const d = structuredClone(DEFAULT); cut(d);
    assert.equal(looksLikeContent(d, DEFAULT), false);
  }
});

test('one line changed in a 6000-line list is found quickly', () => {
  const a = Array.from({ length: 6000 }, (_, i) => 'dòng ' + i), b = [...a];
  b[3000] = 'khác';
  const t = performance.now();
  assert.deepEqual(diffContent(a, b), [{ path: '3000', kind: 'edit', before: 'dòng 3000', after: 'khác' }]);
  assert.ok(performance.now() - t < 2000);
});

test('a project with a new code: links to its window follow, other links stay', async () => {
  const { renameHomeLinks } = await import('../public/js/admin-lib.js');
  const d = { site: { a: { href: '/#du-an/cu' }, b: { href: '/#du-an/cu-2' }, c: { text: '/#du-an/cu' } }, pages: { x: { blocks: [{ link: { href: '/home#du-an/cu' } }] } } };
  assert.equal(renameHomeLinks(d, 'du-an/cu', 'du-an/moi'), 2);
  assert.deepEqual([d.site.a.href, d.site.b.href, d.site.c.text, d.pages.x.blocks[0].link.href], ['/#du-an/moi', '/#du-an/cu-2', '/#du-an/cu', '/home#du-an/moi']);
});

test('a copy from before the tool pages had titles takes theirs from the content in use; a missing section page stays missing', () => {
  const old = structuredClone(DEFAULT); delete old.pages['pdf-pro']; old.pages.home.meta.title = 'Cũ';
  const base = structuredClone(DEFAULT); base.pages['pdf-pro'].meta.title = 'PDF đang dùng';
  const full = fillPages(old, base);
  assert.equal(full.pages['pdf-pro'].meta.title, 'PDF đang dùng');
  assert.equal(full.pages.home.meta.title, 'Cũ');
  assert.ok(looksLikeContent(full, base));
  assert.ok(!('pdf-pro' in old.pages), 'the copy given is left as it is');
  full.pages['pdf-pro'].meta.title = 'x'; assert.equal(base.pages['pdf-pro'].meta.title, 'PDF đang dùng');
  const cut = structuredClone(DEFAULT); delete cut.pages['du-an'];
  assert.ok(!('du-an' in fillPages(cut, base).pages));
  assert.equal(fillPages(base, base), base);
  // a page kept from before its texts and share picture could be edited
  const half = structuredClone(DEFAULT); delete half.pages['update-qlvb'].text; delete half.pages['du-an'].meta.image; half.pages['du-an'].meta.imageAlt = '';
  const whole = fillPages(half, base);
  assert.deepEqual(whole.pages['update-qlvb'].text, base.pages['update-qlvb'].text);
  assert.equal(whole.pages['du-an'].meta.image, base.pages['du-an'].meta.image);
  assert.equal(whole.pages['du-an'].meta.imageAlt, '');
  assert.ok(!('text' in half.pages['update-qlvb']) && !('image' in half.pages['du-an'].meta));
  // texts kept from before one of their parts existed: only that part is added
  const part = structuredClone(DEFAULT); delete part.pages['update-qlvb'].text.history; part.pages['update-qlvb'].text.hero.title = 'Của tôi';
  const filled = fillPages(part, base).pages['update-qlvb'].text;
  assert.deepEqual(filled.history, base.pages['update-qlvb'].text.history);
  assert.equal(filled.hero.title, 'Của tôi');
  for (const x of [null, 'x', {}, { pages: null }]) assert.equal(fillPages(x, base), x);
});

test('a copy saved when the logo was a letter typed in the admin page can still be saved', () => {
  const old = structuredClone(DEFAULT); old.site.header.logo = 'M';
  assert.deepEqual(validate(fillPages(old, DEFAULT)), []);
  assert.equal(old.site.header.logo, 'M', 'the copy given is left as it is');
});

test('a copy saved when the footer had a year and a place takes the copyright line, and can still be saved', () => {
  const old = structuredClone(DEFAULT), { copyright, ...footer } = old.site.footer; old.site.footer = { ...footer, year: '2026', place: 'Hải Phòng' };
  const full = fillPages(old, DEFAULT);
  assert.deepEqual(validate(full), []);
  assert.equal(full.site.footer.copyright, '© 2027 MạnhNT Ecosystem. All rights reserved.');
  assert.equal(old.site.footer.year, '2026', 'the copy given is left as it is');
  const own = structuredClone(DEFAULT); own.site.footer.copyright = '© 2028 X';
  assert.equal(fillPages(own, DEFAULT).site.footer.copyright, '© 2028 X');
});

test('an item dragged to a place between two others lands there, and the rest keep their order', () => {
  const go = (from, before) => { const a = ['a', 'b', 'c', 'd'], to = moveTo(a, from, before); return a.join('') + to; };
  assert.deepEqual([go(0, 3), go(3, 0), go(1, 1), go(1, 2), go(0, 4), go(2, 1)], ['bcad2', 'dabc0', 'abcd1', 'abcd1', 'bcda3', 'acbd1']);
});

test('the field search: names of fields first, then what is written in them; no accents needed', () => {
  const list = [
    { path: 'a', where: 'Chân trang › Email', value: 'x@y.vn' },
    { path: 'b', where: 'Liên hệ › Nhãn', value: 'Gửi email cho tôi' },
    { path: 'c', where: 'Mời cà phê › Số tài khoản', value: '0123' },
  ];
  assert.deepEqual(matchFields(list, 'email').map((x) => x.path), ['a', 'b']);
  assert.deepEqual(matchFields(list, ' so TAI khoan ').map((x) => x.path), ['c']);
  assert.deepEqual(matchFields(list, 'lien he gui').map((x) => x.path), ['b'], 'words of the name and of the text together');
  assert.deepEqual([matchFields(list, '  '), matchFields(list, 'không có'), matchFields(list, 'email', 1).length], [[], [], 1]);
});

test('a choice without a picture (how a tool opens) is stored when picked, and throws nothing', () => {
  const src = readFileSync(new URL('../public/js/admin.js', import.meta.url), 'utf8').match(/\n  function picker\([\s\S]*?\n  }\n/)[0];
  const h = (tag, attrs = {}) => ({ tag, ...attrs });
  const picker = new Function('S', 'h', 'CHOICE_TEXT', `${src}; return picker;`)({ schema: { choices: {} } }, h, {});
  const got = [];
  const sel = picker({ kind: 'choice', name: 'open', options: ['frame', 'tab'] }, 'frame', {}, (v) => got.push(v));
  sel.onchange({ target: { value: 'tab' } });
  assert.deepEqual([sel.tag, got], ['select', ['tab']]);
});

test('drafts: each open tab keeps its own; only those of closed tabs are offered, newest first', () => {
  const draft = (at) => JSON.stringify({ version: 'v', data: { site: {} }, at });
  const store = { 'admin-draft': draft(1), 'admin-draft:a': draft(5), 'admin-draft:b': draft(3), 'admin-draft:c': '{broken', 'admin-draft:d': '{"at":9}', 'site-theme': 'dark' };
  assert.deepEqual(leftDrafts(store, ['admin-draft:a']).map((d) => d.key), ['admin-draft:b', 'admin-draft']); // a: still open in another tab
  assert.deepEqual(leftDrafts({}, []), []);
});

test('an article half written is there again when the owner comes back from another section, with nothing asked', async () => {
  const src = readFileSync(new URL('../public/js/admin.js', import.meta.url), 'utf8').match(/\n  async function switchTo\([\s\S]*?\n  }\n/)[0];
  const S = { section: 'header' }, seen = { asked: 0, left: 0 };
  const news = { editing: () => !seen.left, dirty: () => !seen.left, leave: () => { seen.left++; } };
  const switchTo = new Function('S', 'news', 'seen', `const openMenuList = () => {}, dirty = () => 0, sections = () => [], render = () => {}, WIDE = { matches: true }, window = { scrollTo() {} }, confirm = () => { seen.asked++; return true; }; ${src}; return switchTo;`)(S, news, seen);
  assert.equal(await switchTo('bai-viet'), true);
  assert.deepEqual([S.section, seen], ['bai-viet', { asked: 0, left: 0 }]);
  await switchTo('bai-viet'); // pressed again while writing: back to the list, as before
  assert.deepEqual(seen, { asked: 1, left: 1 });
  seen.left = 0;
  await switchTo('footer');
  assert.deepEqual([S.section, seen], ['footer', { asked: 2, left: 1 }]);
});
