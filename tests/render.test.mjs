// Pages built from content/default.json (src/render/*). The files in public/ are the output for default.json:
// after changing default.json or a template, run `node scripts/sync-static.mjs`. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spliceRegions, renderHtml, siteData, homePages } from '../src/render/page.js';
import { ROUTES, routeFor } from '../src/render/routes.js';
import { DEFAULT } from '../src/content.js';
import { ILLUSTRATIONS } from '../src/render/svgs.js';
import { SHOWN } from './fixtures/fake-env.mjs';
import { BLOCK_TYPES, renderBlocks } from '../src/render/blocks.js';
import { shapeProblems } from '../src/admin/schema.js';
import { renderHeader, renderFooter, renderCoffee, renderMeta, renderNotFound } from '../src/render/chrome.js';

const pub = fileURLToPath(new URL('../public/', import.meta.url));
const readPage = (f) => readFileSync(pub + f, 'utf8').replace(/\r/g, '');

test('spliceRegions replaces only marked regions', () => {
  const html = 'a<!--c:x-->old<!--/c:x-->b<!--c:y-->keep<!--/c:y-->';
  assert.equal(spliceRegions(html, { x: () => 'NEW' }), 'a<!--c:x-->NEW<!--/c:x-->b<!--c:y-->keep<!--/c:y-->');
});

test('broken markers leave the page untouched', () => {
  const errors = console.error; console.error = () => {};
  try {
    for (const html of ['<!--c:x-->a', 'a<!--/c:x-->', '<!--c:x-->1<!--/c:x--><!--c:x-->2<!--/c:x-->', '<!--/c:x-->a<!--c:x-->'])
      assert.equal(spliceRegions(html, { x: () => 'NEW' }), html);
  } finally { console.error = errors; }
});

test('routeFor maps served paths and 404s', () => {
  assert.equal(routeFor('/', 200).file, 'index.html');
  assert.equal(routeFor('/index.html', 200).file, 'index.html');
  assert.equal(routeFor('/src/du-an.html', 200).page, 'du-an');
  assert.equal(routeFor('/src/goc-chia-se', 200).page, 'ghi-chu');
  assert.equal(routeFor('/tools/pdf-pro/', 200).self, 'tools/pdf-pro/');
  assert.equal(routeFor('/khong-co', 404).file, '404.html');
  assert.equal(routeFor('/trang-dang-hoan-thien', 200), null);
  assert.equal(routeFor('/js/main.js', 200), null);
});

test('every public page is in sync with default.json', () => {
  for (const r of ROUTES) {
    const html = readPage(r.file);
    assert.equal(renderHtml(html, r, DEFAULT), html, `${r.file}: chạy node scripts/sync-static.mjs`);
  }
});

test('header follows nav order, hides hidden items and an empty tools menu', () => {
  const d = structuredClone(DEFAULT);
  d.site.header.nav.reverse(); d.site.header.nav[0].hidden = true;
  const h = renderHeader(d, routeFor('/', 200));
  const order = [...h.matchAll(/href="#([a-z-]+)"/g)].map(m => m[1]);
  assert.ok(!order.includes(d.site.header.nav[0].key));
  assert.ok(order.indexOf(d.site.header.nav[1].key) < order.indexOf(d.site.header.nav[2].key));
  assert.ok(h.includes('nav-tools-btn'));
  d.site.tools.forEach(t => t.hidden = true);
  const empty = renderHeader(d, routeFor('/', 200));
  assert.ok(!empty.includes('nav-tools-btn') && !empty.includes('tools/pdf-pro/'));
});

test('tool pages link to themselves with ./ and to home with their base', () => {
  const h = renderHeader(DEFAULT, routeFor('/tools/pdf-pro/', 200));
  assert.ok(h.includes('href="../../#du-an"') && h.includes('href="./"') && h.includes('href="../studio-xu-ly-anh-pro/"'));
  assert.ok(renderHeader(DEFAULT, routeFor('/x', 404)).includes('href="/tools/pdf-pro/"'));
});

test('a tool opened in a new tab gets target=_blank rel=noopener, a bad link gets #', () => {
  const d = structuredClone(DEFAULT);
  d.site.tools.push({ key: 'ngoai', name: 'N <b>', desc: 'D', icon: 'link', href: 'https://example.com/', open: 'tab', hidden: false },
                    { key: 'xau', name: 'X', desc: '', icon: 'link', href: 'javascript:alert(1)', open: 'tab', hidden: false });
  const h = renderHeader(d, routeFor('/', 200));
  assert.match(h, /href="https:\/\/example\.com\/" target="_blank" rel="noopener"/);
  assert.ok(!h.includes('javascript:') && h.includes('N &lt;b&gt;'));
});

test('coffee window and QR follow the data', () => {
  const d = structuredClone(DEFAULT);
  Object.assign(d.site.coffee, { price: 25000, account: '0123456789', holder: 'TEN MOI', bankCode: 'VCB' });
  for (const p of ['/', '/tools/pdf-pro/', '/tools/studio-xu-ly-anh-pro/']) {
    const c = renderCoffee(d, routeFor(p, 200));
    assert.ok(c.includes('25.000 VNĐ') && c.includes('0123456789') && c.includes('TEN MOI'), p);
    assert.ok(!c.includes('0973032890'), p);
  }
  assert.ok(renderCoffee(d, routeFor('/', 200)).includes('VCB-0123456789'));
  assert.deepEqual(siteData(routeFor('/', 200), d).coffee, d.site.coffee);
  d.site.footer.email = 'moi@example.com';
  assert.equal(siteData(routeFor('/x', 404), d).email, 'moi@example.com');
});

test('empty github link hides the button', () => {
  const d = structuredClone(DEFAULT); d.site.footer.github = '';
  for (const p of ['/', '/tools/pdf-pro/']) assert.ok(!renderFooter(d, routeFor(p, 200)).includes('GitHub'), p);
});

test('main.js keeps no account number of its own', () => {
  const js = readFileSync(pub + 'js/main.js', 'utf8');
  assert.ok(!js.includes('0973032890') && !/COFFEE_PRICE\s*=\s*\d/.test(js));
});

test('homePages is today\'s list, and follows the tools', () => {
  assert.deepEqual(homePages(SHOWN), {
    'gioi-thieu': 'src/trang-chu.html', 'nang-luc': 'src/nang-luc.html', 'hanh-trinh': 'src/hanh-trinh.html', 'du-an': 'src/du-an.html',
    'dich-vu': 'src/dich-vu.html', 'ghi-chu': 'src/goc-chia-se.html', 'lien-he': 'src/lien-he.html',
    'studio': 'tools/studio-xu-ly-anh-pro/', 'pdf-pro': 'tools/pdf-pro/', 'ho-tro-tai': 'tools/ho-tro-tai/', 'tien-ich-vbhc': 'tools/tien-ich-tra-cuu-vbhc/', 'doc-van-ban': 'tools/doc-van-ban/', 'tao-ma-qr': 'tools/tao-ma-qr/',
  });
  const d = structuredClone(SHOWN);
  d.site.tools.push({ key: 'moi', name: 'M', desc: '', icon: 'link', href: '/tools/moi/', open: 'frame', hidden: false },
                    { key: 'ngoai', name: 'N', desc: '', icon: 'link', href: 'https://x.vn/', open: 'tab', hidden: false });
  d.site.tools[0].hidden = true;
  const p = homePages(d);
  assert.equal(p.moi, 'tools/moi/'); assert.ok(!('ngoai' in p)); assert.ok(!('studio' in p));
});

test('meta follows the page data and stays escaped', () => {
  const d = structuredClone(DEFAULT);
  d.pages['du-an'].meta = { title: 'Dự án "mới" <b>', description: 'Mô tả & thêm' };
  const m = renderMeta(d, routeFor('/src/du-an', 200));
  assert.ok(m.includes('<title>Dự án &quot;mới&quot; &lt;b&gt;</title>'));
  assert.ok(m.includes('property="og:title" content="Dự án &quot;mới&quot; &lt;b&gt;"'));
  assert.ok(m.includes('property="og:description" content="Mô tả &amp; thêm"'));
  assert.ok(!m.includes('name="description"'), 'a section page has no meta description (noindex), only og:description');
  d.pages.home.meta.description = 'Trang & chủ';
  assert.ok(renderMeta(d, routeFor('/', 200)).includes('name="description" content="Trang &amp; chủ"'));
});

test('every page of the site takes its title from the content', () => {
  for (const r of ROUTES) {
    const d = structuredClone(DEFAULT);
    d.pages[r.page].meta.title = 'TIÊU ĐỀ THỬ'; d.pages[r.page].meta.description = 'MÔ TẢ THỬ';
    const html = renderHtml(readPage(r.file), r, d);
    assert.deepEqual([...html.matchAll(/<title>(.*?)<\/title>/g)].map((m) => m[1]), ['TIÊU ĐỀ THỬ'], r.file);
    for (const tag of ['name="description"', 'property="og:title"', 'property="og:description"']) assert.ok(html.split(tag).length <= 2, `${r.file}: ${tag} twice`);
    if (r.variant !== 'section' && r.page !== '404') assert.ok(html.includes('name="description" content="MÔ TẢ THỬ"') && html.includes('og:title" content="TIÊU ĐỀ THỬ"'), r.file);
  }
});

test('every text of the two software pages comes from the content, escaped, without the hidden items', () => {
  for (const r of ROUTES.filter((x) => DEFAULT.pages[x.page].text && x.page !== 'tin')) { // tin: two texts only, tests/news-pages.test.mjs
    const d = structuredClone(DEFAULT), marks = [];
    const mark = (v) => { if (typeof v === 'string') { marks.push('CHỮ-' + marks.length + '-<i>'); return marks.at(-1); } return v; };
    const walk = (o) => { for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') walk(o[k]); else if (k !== 'icon' && k !== 'accent') o[k] = mark(o[k]); };
    const h = d.pages[r.page].text.history;
    if (h) h.items = h.items.slice(0, 5); // the page shows no more than five versions
    walk(d.pages[r.page].text);
    const html = renderHtml(readPage(r.file), r, d);
    assert.ok(marks.length > 25);
    for (const m of marks) assert.ok(html.includes(m.replace('<i>', '&lt;i&gt;')), r.file + ': ' + m);
    assert.ok(!html.includes('-<i>'));
    const list = Object.values(d.pages[r.page].text).find((g) => g.items).items;
    list[0].hidden = true;
    assert.ok(!renderHtml(readPage(r.file), r, d).includes(list[0].title.replace('<i>', '&lt;i&gt;')));
  }
});

test('the share picture, its text and the site name follow the content', () => {
  const d = structuredClone(DEFAULT);
  d.pages.home.meta.siteName = 'Site "mới"';
  Object.assign(d.pages['du-an'].meta, { image: '/tep/anh-12345678.jpg', imageAlt: 'Ảnh <mới>' });
  const m = renderMeta(d, routeFor('/src/du-an', 200));
  assert.ok(m.includes('og:image" content="https://manh.info.vn/tep/anh-12345678.jpg"'), m);
  assert.ok(m.includes('og:image:alt" content="Ảnh &lt;mới&gt;"') && m.includes('og:site_name" content="Site &quot;mới&quot;"'));
  d.pages['du-an'].meta.image = '';
  assert.ok(renderMeta(d, routeFor('/src/du-an', 200)).includes('https://manh.info.vn/og/og-home.jpg'));
  for (const r of ROUTES.filter((x) => x.metaTags.includes('og'))) {
    const html = readPage(r.file);
    for (const tag of ['og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'og:site_name']) assert.equal(html.split(`property="${tag}"`).length, 2, r.file + ' ' + tag);
  }
});

test('{so-du-an} counts the projects shown on the web: not the hidden ones, nor those of a hidden tool', () => {
  const d = structuredClone(SHOWN);
  const intro = routeFor('/src/trang-chu', 200);
  const items = d.pages['du-an'].blocks[0].items;
  const shown = (n) => { const h = renderHtml(readPage(intro.file), intro, d); assert.ok(!h.includes('{so-du-an}')); assert.match(h, new RegExp('>\\s*' + n + '\\s*<[\\s\\S]{0,200}Dự án cá nhân')); };
  shown(items.length);
  items[5].hidden = true; shown(items.length - 1);
  d.site.tools.find((t) => t.key === 'ho-tro-tai').hidden = true; shown(items.length - 2);
  assert.equal(siteData(intro, d).owner, SHOWN.site.footer.owner);
});

test('404 page text and buttons follow the data', () => {
  const d = structuredClone(DEFAULT);
  d.site.notFound.title = 'Lạc <đường>';
  d.site.notFound.buttons = [{ label: 'Về nhà', icon: 'house', href: '/', primary: true }, { label: 'Xấu', icon: 'x', href: 'javascript:x' }];
  const h = renderNotFound(d, routeFor('/x', 404));
  assert.ok(h.includes('Lạc &lt;đường&gt;') && h.includes('href="/"') && h.includes('Về nhà'));
  assert.ok(!h.includes('javascript:') && !h.includes('Studio ảnh'));
  d.site.notFound.buttons[1].hidden = true;
  assert.ok(!renderNotFound(d, routeFor('/x', 404)).includes('Xấu'), 'a hidden button is left out');
});

const blocksOf = (html) => [...html.matchAll(/data-block="([^"]+)"/g)].map(m => m[1]);
test('blocks follow order, width, hidden; unknown types are skipped', () => {
  const page = { grid: { bp: 'md', gap: '5' }, blocks: [
    { id: 'a', type: 'text', width: 7, hidden: false, title: 'A', paragraphs: ['x'] },
    { id: 'b', type: 'khong-co', width: 12, hidden: false },
    { id: 'c', type: 'text', width: 5, hidden: true, title: 'C', paragraphs: [] },
    { id: 'd', type: 'stack', width: 4, hidden: false, blocks: [{ id: 'e', type: 'text', width: 12, hidden: false, title: 'E', paragraphs: [] }] },
  ] };
  const html = renderBlocks(page, { route: routeFor('/src/trang-chu', 200), data: DEFAULT, page });
  assert.deepEqual(blocksOf(html), ['a', 'd', 'e']);
  assert.match(html, /data-block="a"[^>]*md:col-span-7|md:col-span-7[^>]*data-block="a"/);
});

test('every block type declares its fields', () => {
  for (const [type, t] of Object.entries(BLOCK_TYPES)) {
    assert.ok(t.label && Array.isArray(t.fields), type);
    for (const f of t.fields) assert.ok(['text', 'rich', 'href', 'icon', 'accent', 'illustration', 'image', 'number', 'bool', 'choice', 'list', 'group', 'blocks'].includes(f.kind), `${type}.${f.name}`);
  }
});

test('timeline and skills render items in data order', () => {
  const d = structuredClone(DEFAULT);
  const tl = d.pages['hanh-trinh'].blocks.find(b => b.type === 'timeline');
  tl.items.reverse();
  const html = renderHtml(readPage('src/hanh-trinh.html'), routeFor('/src/hanh-trinh', 200), d);
  const years = [...html.matchAll(/data-year="([^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(years, tl.items.map(i => i.year));
  const sk = d.pages['nang-luc'].blocks.find(b => b.type === 'skills');
  sk.groups[0].items.reverse();
  const nl = renderHtml(readPage('src/nang-luc.html'), routeFor('/src/nang-luc', 200), d);
  const labels = sk.groups[0].items.map(i => nl.indexOf(i.label.replace(/&/g, '&amp;')));
  assert.ok(labels.every((x, i) => x > 0 && (i === 0 || x > labels[i - 1])));
});

test('projects page: filters, cards and modal data come from one block', () => {
  const r = routeFor('/src/du-an', 200);
  const sd = siteData(r, SHOWN);
  assert.deepEqual(Object.keys(sd.projects), ['studio', 'pdfpro', 'quan-ly-van-ban-den', 'nhac-het-gio', 'videodl', 'portfolio', 'datacleaner', 'doc-van-ban']);
  const d = structuredClone(SHOWN);
  const pb = d.pages['du-an'].blocks.find(b => b.type === 'projects');
  pb.items[0].detail.features = ['<img src=x onerror=alert(1)>'];
  const html = renderHtml(readPage('src/du-an.html'), r, d);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('\\u003cimg src=x'));
  assert.equal([...html.matchAll(/data-action="project"/g)].length, pb.items.filter(i => !i.hidden).length);
  pb.items[1].hidden = true;
  const h2 = renderHtml(readPage('src/du-an.html'), r, d);
  assert.ok(h2.includes('Tất cả (7)') && !h2.includes('data-arg="pdfpro"') && !('pdfpro' in siteData(r, d).projects));
});

test('home.js holds no project or article text', () => {
  const js = readFileSync(pub + 'js/home.js', 'utf8');
  assert.ok(!js.includes('PROJECTS_DATA = {') && !js.includes('ARTICLES_DATA = {') && !js.includes('Studio Xử Lý Ảnh Toàn Diện'));
});

test('contact topics and resource prefill come from the data', () => {
  const d = structuredClone(DEFAULT);
  const form = d.pages['lien-he'].blocks.find(b => b.type === 'contactForm');
  form.topics = ['Chủ đề A', 'Chủ đề <B>'];
  const html = renderHtml(readPage('src/lien-he.html'), routeFor('/src/lien-he', 200), d);
  assert.deepEqual([...html.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map(m => m[1]).filter(Boolean), ['Chủ đề A', 'Chủ đề &lt;B&gt;']);
  for (const id of ['quick-contact-form', 'contact-name', 'contact-email', 'contact-topic', 'contact-message', 'contact-turnstile', 'contact-success-box', 'faq-accordion'])
    assert.ok(html.includes(`id="${id}"`), id);
  // every "Nhận mẫu" button names a topic the contact form offers
  const topics = DEFAULT.pages['lien-he'].blocks.find(b => b.type === 'contactForm').topics;
  const dv = renderHtml(readPage('src/dich-vu.html'), routeFor('/src/dich-vu', 200), DEFAULT);
  const asked = [...dv.matchAll(/data-action="resource"[^>]*data-topic="([^"]*)"/g)].map(m => m[1].replace(/&amp;/g, '&'));
  assert.equal(asked.length, 3);
  for (const t of asked) assert.ok(topics.includes(t), t);
});

test('articles: one card and one modal entry per visible article', () => {
  const sd = siteData(routeFor('/src/goc-chia-se', 200), DEFAULT);
  assert.deepEqual(Object.keys(sd.articles), ['theo_doi_van_ban_den', 'cloudflare_pages', 'excel_automation']);
  assert.equal(sd.articles.cloudflare_pages.meta, '28/11/2026 • 3 phút đọc');
  const html = renderHtml(readPage('src/goc-chia-se.html'), routeFor('/src/goc-chia-se', 200), DEFAULT);
  assert.equal([...html.matchAll(/data-action="article"/g)].length, 3);
  assert.ok(html.includes('id="article-modal"'));
});

test('names from the data that are object built-ins are not block types, colours or pictures', () => {
  const page = { grid: { bp: 'lg' }, blocks: [
    { id: 'a', type: 'constructor', width: 12 },
    { id: 'b', type: 'pageTitle', width: 12, accent: 'constructor', eyebrow: 'E', icon: 'svg:__proto__', title: 'T', desc: 'D' },
  ] };
  const html = renderBlocks(page, { route: routeFor('/src/nang-luc', 200), data: DEFAULT, page });
  assert.ok(!html.includes('data-block="a"'));
  assert.ok(html.includes('bg-indigo-500/10') && !html.includes('undefined'));
  const d = structuredClone(DEFAULT); d.pages['du-an'].blocks[0].items[0].illustration = 'constructor';
  assert.ok(!renderHtml(readPage('src/du-an.html'), routeFor('/src/du-an', 200), d).includes('undefined'));
});

// the admin page builds its forms from the fields (src/admin/schema.js): every value of the default content must have a field of the right kind
test('block fields describe the default content exactly', () => {
  assert.deepEqual(shapeProblems(DEFAULT), []);
});

test('a tool whose key is a section name never takes over that section', () => {
  const d = structuredClone(DEFAULT); d.site.tools[0].key = 'du-an';
  assert.equal(homePages(d)['du-an'], 'src/du-an.html');
});

test('keys in the default content are unique', () => {
  const dup = (arr, what) => { const seen = new Set(); for (const k of arr) { assert.ok(!seen.has(k), `${what}: ${k} twice`); seen.add(k); } };
  dup([...DEFAULT.site.header.nav.map((n) => n.key), ...DEFAULT.site.tools.map((t) => t.key)], 'menu and tool keys');
  for (const [p, pg] of Object.entries(DEFAULT.pages)) {
    dup((pg.blocks || []).flatMap((b) => [b.id, ...(b.blocks || []).map((x) => x.id)]), `${p} block ids`);
    for (const b of pg.blocks || []) if (b.type === 'projects' || b.type === 'articles') dup(b.items.map((x) => x.key), `${p}.${b.id} keys`);
  }
});

test('a hidden item of any list is not shown', () => {
  const d = structuredClone(DEFAULT);
  const page = d.pages['gioi-thieu'];
  const btn = page.blocks[0].buttons[1], card = page.blocks.find((b) => b.type === 'cards').items[0];
  btn.hidden = true; card.hidden = true;
  const html = renderBlocks(page, { route: routeFor('/src/trang-chu', 200), data: d, page });
  assert.ok(!html.includes(`>${btn.label}<`) && !html.includes(card.title), 'hidden button and card left out');
  btn.hidden = false; card.hidden = false;
  const shown = renderBlocks(page, { route: routeFor('/src/trang-chu', 200), data: d, page });
  assert.ok(shown.includes(card.title));
});

test('a project without a detail window has no detail button', () => {
  const d = structuredClone(DEFAULT);
  const page = d.pages['du-an'], items = page.blocks.find((b) => b.type === 'projects').items;
  items.push({ key: 'moi', category: 'webapp', title: 'Dự án mới', desc: 'x', featured: false, imageRight: false });
  const html = renderBlocks(page, { route: routeFor('/src/du-an', 200), data: d, page });
  assert.ok(html.includes('Dự án mới'));
  assert.ok(!html.includes('data-arg="moi"'), 'no button opening an empty window');
  assert.equal((html.match(/data-action="project"/g) || []).length, (DEFAULT.pages['du-an'].blocks.find((b) => b.type === 'projects').items.filter((x) => x.detail).length));
});

test('the home page carries the code redirects for js/main.js; other pages do not', () => {
  const d = { ...structuredClone(DEFAULT), redirects: { 'pdf-cu': 'pdf-pro' } };
  assert.deepEqual(siteData(routeFor('/', 200), d).redirects, { 'pdf-cu': 'pdf-pro' });
  assert.equal(siteData(routeFor('/src/du-an', 200), d).redirects, undefined);
  assert.equal(siteData(routeFor('/', 200), DEFAULT).redirects, undefined);
});

test('a hidden tool: its project card is not on the page; shown again, it is back', () => {
  const r = routeFor('/src/du-an', 200);
  const html = readFileSync(fileURLToPath(new URL('../public/src/du-an.html', import.meta.url)), 'utf8');
  const d = structuredClone(DEFAULT);
  d.site.tools.find((t) => t.key === 'pdf-pro').hidden = true;
  const off = renderHtml(html, r, d);
  assert.ok(!off.includes('data-arg="pdfpro"'));
  assert.ok(off.includes('data-arg="studio"'));
  d.site.tools.find((t) => t.key === 'pdf-pro').hidden = false;
  assert.ok(renderHtml(html, r, d).includes('data-arg="pdfpro"'));
});

test('every pop-up window of the pages fits the screen and scrolls inside', () => {
  for (const r of ROUTES) {
    const html = renderHtml('<!--c:modals--><!--/c:modals-->', r, DEFAULT);
    for (const m of html.matchAll(/id="((?:project|article|coffee)-modal)"[\s\S]*?<div class="([^"]*)"/g)) assert.match(m[2], /max-h-\[/, `${r.file} ${m[1]}`);
  }
  assert.match(renderHtml('<!--c:modals--><!--/c:modals-->', ROUTES.find((x) => x.page === 'du-an'), DEFAULT), /id="project-modal"[\s\S]*?<div class="[^"]*overflow-y-auto/);
});

test('a projects or articles block inside a column group keeps its detail window', () => {
  const r = ROUTES.find((x) => x.page === 'du-an'), d = structuredClone(DEFAULT), page = d.pages['du-an'];
  const i = page.blocks.findIndex((b) => b.type === 'projects'), { width, ...inner } = page.blocks[i];
  page.blocks[i] = { id: 'cot', type: 'stack', width: 12, hidden: false, blocks: [inner] };
  assert.deepEqual(Object.keys(siteData(r, d).projects), Object.keys(siteData(r, DEFAULT).projects));
  assert.ok(renderHtml('<!--c:modals--><!--/c:modals-->', r, d).includes('id="project-modal"'));
  page.blocks[i].hidden = true;
  assert.equal(siteData(r, d).projects, undefined);
});

test('free templates: with a file the button downloads it, without one it still opens the contact form', () => {
  const block = structuredClone(DEFAULT.pages['dich-vu'].blocks.find((b) => b.type === 'resources'));
  const draw = () => BLOCK_TYPES.resources.render(block, { span: '' });
  assert.equal(draw().match(/data-action="resource"/g).length, block.items.length);
  assert.ok(!draw().includes(' download'));
  block.items[0].file = '/mau-bieu/theo-doi.xlsx';
  assert.match(draw(), /<a\s[^>]*href="\/mau-bieu\/theo-doi\.xlsx"[^>]* download/);
  assert.match(draw(), /Tải về/);
  assert.equal(draw().match(/data-action="resource"/g).length, block.items.length - 1);
  block.downloadLabel = 'Lấy tệp';
  assert.match(draw(), /Lấy tệp/);
  block.items[0].file = 'javascript:alert(1)';
  assert.ok(!draw().includes('javascript:'));
});

test('the stand-in for the coffee QR code is drawn on the page: the account number goes to no other site', () => {
  const html = renderCoffee(DEFAULT, routeFor('/', 200));
  const src = html.match(/data-fallback="([^"]+)"/)[1];
  assert.match(src, /^data:image\/svg\+xml,/);
  const svg = decodeURIComponent(src.slice(src.indexOf(',') + 1));
  assert.ok(svg.includes(DEFAULT.site.coffee.account) && svg.includes(DEFAULT.site.coffee.bankShort));
  const odd = structuredClone(DEFAULT);
  odd.site.coffee.bankShort = 'A<b>&"B';
  assert.ok(!decodeURIComponent(renderCoffee(odd, routeFor('/', 200)).match(/data-fallback="([^"]+)"/)[1]).includes('<b>'));
});

test('every project drawing says what it shows', () => {
  for (const [k, x] of Object.entries(ILLUSTRATIONS)) assert.match(x.svg, /^<svg [^>]*role="img" aria-label="[^"]+"/, k);
});

test('no page shows the ** of a bold word as it is written', () => {
  for (const r of ROUTES) {
    const words = readFileSync(new URL('../public/' + r.file, import.meta.url), 'utf8').replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '');
    assert.doesNotMatch(words, /\*\*/, r.file);
  }
});
