// Trang quản trị nội dung (/admin). Đọc nội dung + mô tả trường từ GET /api/admin/content, dựng form theo mô tả đó,
// lưu bằng PUT /api/admin/content (Worker kiểm tra lại mọi thứ: src/admin/validate.js). Chữ người sửa nhập chỉ được gán bằng
// .value / textContent, không bao giờ qua innerHTML.
import { renameHomeLinks, diffContent, looksLikeContent, fillPages, findText, replaceText, addRedirect, toolRefs, dropToolRefs, retargetTool, leftDrafts, moveTo, matchFields } from './admin-lib.js';
import { newsSection } from './admin-tin.js';

(() => {
  'use strict';
  const API = '/api/admin/content';
  // each open tab keeps its own draft, and holds a lock with the same name while it is open: a draft without a lock was left by a closed tab
  const DRAFT = `admin-draft:${crypto.randomUUID()}`;
  navigator.locks?.request(DRAFT, () => new Promise(() => {}));
  const WIDTHS = { 12: '12 cột (toàn hàng)', 8: '8 cột (2/3)', 7: '7 cột', 6: '6 cột (1/2)', 5: '5 cột', 4: '4 cột (1/3)' };
  const S = { version: null, data: null, base: null, schema: null, section: 'tong-quan', opened: new WeakSet(), note: '', focus: '' }; // focus: the data-key of the button the keyboard goes to after the next render
  const app = document.getElementById('admin-app');

  // ---------- small helpers ----------
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c);
    return el;
  }
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const label = (f) => f.label || S.schema.labels[f.name] || f.name;
  const BTN = 'adm-btn', MAIN = 'adm-btn is-main';
  const btn = (text, onclick, extra = {}) => h('button', { type: 'button', class: BTN, text, onclick, ...extra });
  const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';
  // a drawing of js/vendor/lucide.min.js (only the names written as ic('…') are in that file: scripts/lucide-subset.mjs)
  const SVG = 'http://www.w3.org/2000/svg';
  const ic = (name) => {
    const svg = document.createElementNS(SVG, 'svg');
    const put = (el, attrs) => { for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
    put(svg, { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'adm-ic' });
    const kids = window.lucide?.icons[name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())] || [];
    for (const [tag, attrs] of kids) svg.append(put(document.createElementNS(SVG, tag), attrs));
    return svg;
  };
  const ibtn = (icon, name, onclick, extra = {}) => h('button', { type: 'button', class: 'adm-ib', title: name, 'aria-label': name, onclick, ...extra }, icon);
  const plain = (s) => String(s || '').replace(/\*\*/g, '');

  // a blank value for each field kind, so a new block or item has the shape the Worker expects
  function blank(f) {
    switch (f.kind) {
      case 'list': case 'blocks': return [];
      case 'group': return Object.fromEntries(f.fields.map((x) => [x.name, blank(x)]));
      case 'bool': return false;
      case 'number': return 0;
      case 'choice': return f.options[0];
      default: return '';
    }
  }
  // groups (a project's link or detail window) stay absent until something is typed in them: an empty one would show an empty button
  const blankItem = (fields) => (fields[0] && fields[0].name ? Object.fromEntries(fields.filter((f) => !f.readonly && f.kind !== 'group').map((f) => [f.name, blank(f)])) : blank(fields[0]));
  const empty = (v) => v === '' || v === false || v === 0 || v == null || (Array.isArray(v) ? v.length === 0 : typeof v === 'object' && Object.values(v).every(empty));
  function uniqueKey(base, taken) {
    const root = String(base || 'moi').replace(/-\d+$/, '') || 'moi';
    for (let i = 2; ; i++) if (!taken.includes(`${root}-${i}`)) return `${root}-${i}`;
  }
  const pageIds = (page) => (page.blocks || []).flatMap((b) => [b.id, ...(b.blocks || []).map((x) => x.id)]);

  // ---------- state ----------
  let draftTimer = 0;
  const keepDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify({ version: S.version, data: S.data, at: Date.now(), section: S.section })); } catch { /* full or blocked: only the draft is lost */ } };
  function changed(now) {
    clearTimeout(draftTimer);
    if (now === true) return keepDraft();
    updateBar();
    draftTimer = setTimeout(keepDraft, 500);
    refreshPreview(1200);
  }
  const dropDraft = (key = DRAFT) => { if (key === DRAFT) clearTimeout(draftTimer); localStorage.removeItem(key); };
  const dirty = () => diffContent(S.base, S.data).length;

  async function load(askDraft) {
    setStatus('Đang tải nội dung…');
    let res;
    try { res = await fetch(API, { headers: { Accept: 'application/json' }, cache: 'no-store' }); } catch { return setStatus('Không tải được nội dung: mất mạng hoặc phiên đăng nhập đã hết hạn. Tải lại trang.', true); }
    if (res.status === 403) return setStatus('Bạn chưa đăng nhập hoặc phiên đã hết hạn. Tải lại trang để đăng nhập.', true);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setStatus(body.error || `Lỗi ${res.status} khi tải nội dung.`, true);
    S.schema = body.schema; S.version = body.version; S.data = body.data; S.base = clone(body.data); S.savedAt = body.savedAt;
    if (askDraft) {
      const live = navigator.locks ? (await navigator.locks.query()).held.map((l) => l.name) : [];
      for (const draft of leftDrafts(localStorage, live)) {
        if (same(draft.data, S.data)) { dropDraft(draft.key); continue; }
        const when = new Date(draft.at).toLocaleString('vi-VN');
        const newer = draft.version !== S.version ? '\n\nLưu ý: trên web đã có bản lưu mới hơn từ lúc đó. Khôi phục thì khi Lưu sẽ được báo "đã đổi ở tab khác".' : '';
        if (confirm(`Có bản đang sửa dở chưa lưu (lúc ${when}). Khôi phục bản đó?${newer}`)) { S.data = fillPages(draft.data, S.base); S.version = draft.version; if (sections().some(([k]) => k === draft.section)) S.section = draft.section; changed(true); }
        dropDraft(draft.key); // taken over by this tab, or not wanted
        if (dirty()) break; // older ones are asked about next time
      }
    }
    render();
    setStatus(S.savedAt ? `Bản đang dùng lưu lúc ${new Date(S.savedAt).toLocaleString('vi-VN')}.` : 'Đang dùng nội dung mặc định (chưa lưu lần nào).');
  }

  // ---------- sections ----------
  const PAGE_ICONS = { 'gioi-thieu': () => ic('user-round'), 'nang-luc': () => ic('gauge'), 'hanh-trinh': () => ic('route'), 'du-an': () => ic('folder-kanban'), 'dich-vu': () => ic('handshake'), 'ghi-chu': () => ic('notebook-pen'), 'lien-he': () => ic('mail') };
  const TEXT_ICONS = { video: () => ic('video'), 'update-qlvb': () => ic('file-stack'), 'nhac-het-gio': () => ic('alarm-clock'), tin: () => ic('newspaper') };
  const textPage = (key) => ({ key, name: pageName(key), icon: TEXT_ICONS[key] || (() => ic('file-text')), about: 'Chữ trên trang. Bấm một phần để mở ra sửa.' });
  // the menu: [group, its sections]
  function groups() {
    const navLabel = (k) => (S.data.site.header.nav.find((n) => n.key === k) || {}).label || k, texts = Object.keys(S.schema.texts);
    return [
      ['', [{ key: 'tong-quan', name: 'Tổng quan', icon: () => ic('layout-dashboard'), about: 'Việc đang chờ bạn và tình hình trang tin.' }]],
      ['Tin tức', [
        { key: 'bai-viet', name: 'Bài viết', icon: () => ic('newspaper'), about: 'Bài lên web khi bạn bấm "Đăng lên web", hẹn giờ, hoặc bấm Duyệt trên Telegram. Bài đã gỡ vẫn giữ ở đây, đăng lại được.' },
        { key: 'chu-de', name: 'Chủ đề gợi ý', icon: () => ic('lightbulb'), about: 'Trợ lý ưu tiên viết các chủ đề này. Có bài rồi thì xóa chủ đề đi.' },
        ...texts.filter((k) => k === 'tin').map((k) => ({ ...textPage(k), name: 'Đầu trang tin', icon: () => ic('heading') }))]],
      ['Các trang', S.schema.choices.sections.map((k) => ({ key: k, name: navLabel(k), icon: PAGE_ICONS[k] || (() => ic('file-text')), about: 'Mỗi khối là một phần của trang. Bấm tên khối để sửa, kéo hoặc bấm mũi tên để đổi chỗ.' }))],
      ['Công cụ và phần mềm', [
        { key: 'tools', name: 'Menu Công cụ', icon: () => ic('wrench'), about: '"Trong khung trang chủ": chỉ trang trong site, mở ở /#mã. "Tab mới": cho link ngoài (https://…).' },
        ...texts.filter((k) => k !== 'tin').map(textPage)]],
      ['Khung website', [
        { key: 'header', name: 'Thanh trên', icon: () => ic('panel-top'), about: 'Tên thương hiệu và các mục menu ở đầu mọi trang.' },
        { key: 'footer', name: 'Chân trang', icon: () => ic('panel-bottom'), about: 'Thông tin liên hệ và dòng bản quyền ở cuối trang.' },
        { key: 'coffee', name: 'Mời cà phê', icon: () => ic('coffee'), about: 'Đổi số tài khoản thì khi Lưu phải gõ lại số mới để xác nhận.' },
        { key: 'titles', name: 'Tiêu đề trình duyệt', icon: () => ic('app-window'), about: 'Hiện trên tab trình duyệt, trên Google và khi chia sẻ link. Tiêu đề nên dưới 60 ký tự, mô tả nên dưới 160. Facebook/Zalo có thể còn giữ bản xem trước cũ của link một thời gian.' },
        { key: 'notFound', name: 'Trang 404', icon: () => ic('file-x'), about: 'Trang hiện khi địa chỉ không có trên web.' }]],
      ['Hệ thống', [
        { key: 'files', name: 'Ảnh & tệp', icon: () => ic('image'), about: 'Ảnh JPG, PNG, WebP và tệp PDF, Word, Excel, PowerPoint, ZIP, mỗi tệp tối đa 10 MB. Tải lên là có link ngay, ai có link đều mở được: đừng tải tài liệu mật hay có thông tin cá nhân. Ảnh JPG được thu về tối đa 2000 px và bỏ vị trí chụp.' },
        { key: 'sao-luu', name: 'Lịch sử và sao lưu', icon: () => ic('history'), about: 'Lấy lại bản cũ, tải bản sao lưu, tìm và thay chữ trên toàn website.' },
        { key: 'redirects', name: 'Chuyển hướng mã', icon: () => ic('arrow-right-left'), about: 'Đổi mã một công cụ, dự án hay bài viết đã có trên web thì mã cũ được ghi ở đây, để link cũ (đã chia sẻ) tự mở mã mới. Xóa một dòng thì link cũ đó không còn chuyển.' }]],
    ];
  }
  const all = () => groups().flatMap(([, list]) => list);
  const sections = () => all().map((x) => [x.key, x.name]);
  const NEWS = ['tong-quan', 'bai-viet', 'chu-de']; // kept by the news part (js/admin-tin.js), saved by its own buttons

  // ---------- the page around the forms: menu, head, panel, preview. Made once; render() fills it ----------
  const NARROW = matchMedia('(max-width: 899px)'), WIDE = matchMedia('(min-width: 1180px)');
  const menuBox = h('nav', { class: 'adm-menu', 'aria-label': 'Các phần' });
  const found = h('div', { class: 'adm-found', hidden: true });
  const search = h('input', { class: 'adm-search', type: 'search', placeholder: 'Tìm ô cần sửa', 'aria-label': 'Tìm ô cần sửa', 'aria-keyshortcuts': 'Control+K', autocomplete: 'off', oninput: () => showFound(),
    onkeydown: (e) => { if (e.key === 'Enter') found.querySelector('button')?.click(); if (e.key === 'Escape') { search.value = ''; showFound(); } } });
  const menuBtn = h('button', { type: 'button', class: 'adm-btn adm-menu-btn', 'aria-expanded': 'false', onclick: () => openMenuList(menuBtn.getAttribute('aria-expanded') !== 'true') }, ic('menu'), h('span', { text: 'Menu' }));
  const openMenuList = (on) => { menuBtn.setAttribute('aria-expanded', String(on)); side.classList.toggle('is-open', on); };
  const side = h('aside', { class: 'adm-side' }, h('div', { class: 'adm-search-box' }, ic('search'), search, ibtn(ic('x'), 'Đóng menu', () => { openMenuList(false); menuBtn.focus(); }), found), menuBox);
  const headBox = h('div', { class: 'adm-head' }), panelBox = h('div', { class: 'adm-panel' });
  const mainBox = h('main', { class: 'adm-main' }, headBox, panelBox);
  let waiting = 0; // articles waiting for the owner, beside "Bài viết"

  function drawMenu() {
    const inMenu = menuBox.contains(document.activeElement);
    menuBox.replaceChildren(...groups().map(([name, list]) => h('div', { class: 'adm-group' }, name ? h('p', { text: name }) : null,
      list.map((x) => h('button', { type: 'button', 'aria-current': x.key === S.section ? 'page' : null, onclick: () => switchTo(x.key) }, x.icon(), h('span', { text: x.name }),
        x.key === 'bai-viet' && waiting ? h('b', { class: 'adm-wait', title: `${waiting} bài chờ duyệt`, text: waiting }) : null)))));
    const on = menuBox.querySelector('[aria-current]');
    if (on && !NARROW.matches) { const a = on.getBoundingClientRect(), b = side.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) side.scrollTop += a.top - b.top - b.height / 2; }
    if (on && inMenu) on.focus({ preventScroll: true });
  }

  function render() {
    const key = S.focus || document.activeElement?.dataset?.key;
    S.focus = '';
    const at = all().find((x) => x.key === S.section) || all()[0];
    S.section = at.key;
    drawMenu();
    const editing = at.key === 'bai-viet' && news.editing();
    headBox.replaceChildren(menuBtn, h('div', { class: 'adm-head-text' }, h('h1', { text: editing ? 'Soạn bài' : at.name }), editing ? null : h('p', { class: 'adm-note', text: at.about })),
      h('div', { class: 'adm-head-do' }, ['tong-quan', 'bai-viet'].includes(at.key) && !editing ? news.writeBtn() : null,
        target() ? h('button', { type: 'button', class: 'adm-btn', 'aria-pressed': String(S.preview), onclick: () => showPreview(!S.preview) }, ic('eye'), 'Xem trước') : null));
    panelBox.replaceChildren(...[sectionPanel(at.key)].flat());
    if (NEWS.includes(at.key) && !dirty()) bar.remove(); else mainBox.append(bar); // an article has its own buttons
    if (key) app.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    updateBar();
    drawIcons();
    placePreview();
  }

  function card(title, ...kids) {
    return h('section', { class: 'adm-card' }, title ? h('h2', { text: title }) : null, ...kids);
  }

  function sectionPanel(key) {
    const s = S.data.site, F = S.schema.site;
    if (key === 'tong-quan') return news.overview(siteCard());
    if (key === 'bai-viet') return news.panel();
    if (key === 'chu-de') return news.topics();
    if (key === 'tools') return toolsEditor();
    if (key === 'redirects') return redirectsPanel();
    if (key === 'titles') return titlesPanel();
    if (key === 'files') return card(null, filesList());
    if (key === 'sao-luu') return backupPanel();
    if (F[key]) return card(null, form(() => s[key], F[key], `site.${key}`));
    if (S.schema.texts[key]) {
      const text = S.data.pages[key].text;
      return h('div', { class: 'adm-rows' }, S.schema.texts[key].map((g) => {
        const p = `pages.${key}.text.${g.name}`, draw = () => form((create) => (create ? (text[g.name] ??= {}) : text[g.name]), g.fields, p);
        return text[g.name] && S.schema.texts[key].length > 1 ? row({ p, it: text[g.name], title: g.label, sub: groupSummary(text[g.name]), body: draw }) : card(g.label, draw());
      }));
    }
    const page = S.data.pages[key];
    return blockList(page, page.blocks, `pages.${key}.blocks`, false);
  }
  // the website beside the news on the first screen
  function siteCard() {
    const hidden = S.schema.choices.sections.reduce((n, k) => n + S.data.pages[k].blocks.filter((b) => b.hidden).length, 0);
    const line = (name, value) => h('div', {}, h('dt', { text: name }), h('dd', { text: value }));
    return card('Website',
      h('dl', { class: 'adm-facts' }, line('Lưu lần cuối', S.savedAt ? when(S.savedAt) : 'chưa lưu lần nào'), line('Công cụ đang hiện', `${S.data.site.tools.filter((t) => !t.hidden).length}/${S.data.site.tools.length}`), line('Khối đang ẩn', String(hidden))),
      h('div', { class: 'flex flex-wrap gap-2' }, btn('Lịch sử và sao lưu', () => switchTo('sao-luu')), btn('Ảnh & tệp', () => switchTo('files'))));
  }

  // ---------- search ----------
  const SKIP = new Set(['id', 'type', 'updatedAt']);
  function leaves(v, path, out = []) {
    if (v && typeof v === 'object') { for (const [k, x] of Object.entries(v)) if (!SKIP.has(k)) leaves(x, `${path}.${k}`, out); } else if (typeof v === 'string' || typeof v === 'number') out.push({ path, value: String(v) });
    return out;
  }
  function showFound() {
    const q = search.value.trim();
    found.hidden = !q || !S.data;
    if (found.hidden) return;
    const done = (fn) => () => { search.value = ''; found.hidden = true; fn(); };
    const list = [...leaves(S.data.site, 'site'), ...leaves(S.data.pages, 'pages')];
    const names = sectionNames();
    for (const x of list) x.where = where(x.path, S.data, names);
    const places = matchFields(all().map((x) => ({ ...x, where: x.name, value: '' })), q, 4), fields = matchFields(list, q, 14);
    found.replaceChildren(...places.map((x) => h('button', { type: 'button', onclick: done(() => switchTo(x.key)) }, x.icon(), h('span', {}, h('b', { text: x.name })))),
      ...fields.map((x) => h('button', { type: 'button', onclick: done(async () => { const key = sectionOf(x.path); if (key === S.section || await switchTo(key)) goTo(x.path); }) }, h('span', {}, h('b', { text: x.where }), h('small', { text: cut(plain(x.value), 90) || '(trống)' })))),
      ...(places.length || fields.length ? [] : [h('p', { class: 'adm-note', text: 'Không thấy ô nào.' })]),
      h('button', { type: 'button', onclick: done(() => openFind(q)) }, ic('arrow-right-left'), h('span', {}, h('b', { text: `Tìm và thay "${cut(q, 40)}"` }))));
  }
  document.addEventListener('pointerdown', (e) => { if (!found.hidden && !e.target.closest('.adm-search-box')) found.hidden = true; });
  search.addEventListener('focus', () => showFound());

  // ---------- one line of a list: an item or a block, opened in place ----------
  const toggle = (it, p) => { S.opened.has(it) ? S.opened.delete(it) : S.opened.add(it); S.focus = p; render(); };
  function row({ p, it, title, sub, icon, hidden, list, i, tools, body }) {
    const open = S.opened.has(it), key = p.slice(0, p.lastIndexOf('.'));
    const el = h('div', { class: `adm-row${hidden ? ' is-hidden' : ''}${open ? ' is-open' : ''}`, 'data-path': p },
      h('div', { class: 'adm-row-head' },
        list ? h('span', { class: 'adm-grip', draggable: 'true', title: 'Kéo để đổi chỗ', 'aria-hidden': 'true',
          ondragstart: (e) => { S.drag = { key, i }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(el.firstElementChild, 12, 12); el.classList.add('is-dragged'); },
          ondragend: () => { S.drag = null; el.classList.remove('is-dragged'); } }, ic('grip-vertical')) : null,
        h('button', { type: 'button', class: 'adm-row-name', 'aria-expanded': String(open), 'data-key': p, onclick: () => toggle(it, p) },
          open ? ic('chevron-down') : ic('chevron-right'), icon || null, h('span', {}, h('b', { text: title }), sub ? h('small', { text: sub }) : null), hidden ? h('em', { text: 'Đang ẩn' }) : null),
        tools ? h('div', { class: 'adm-row-do' }, tools) : null),
      open ? h('div', { class: 'adm-row-body' }, body()) : null);
    if (!list) return el;
    const after = (e) => { const r = el.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
    el.addEventListener('dragover', (e) => { if (S.drag?.key !== key) return; e.preventDefault(); el.dataset.drop = after(e) ? 'after' : 'before'; });
    el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) delete el.dataset.drop; });
    el.addEventListener('drop', (e) => {
      if (S.drag?.key !== key) return;
      e.preventDefault(); delete el.dataset.drop;
      const from = S.drag.i, to = moveTo(list, from, i + after(e));
      S.drag = null;
      if (to !== from) { S.focus = `${key}.${to}`; changed(); render(); }
    });
    return el;
  }
  // show/hide, up, down, and the rest under "…"
  function rowTools({ p, it, list, i, hide, more }) {
    const go = (d, name) => () => { const to = i + d; if (to < 0 || to >= list.length) return; [list[i], list[to]] = [list[to], list[i]]; S.focus = `${p.slice(0, p.lastIndexOf('.'))}.${to}|${name}`; changed(); render(); };
    return [
      hide ? ibtn(it.hidden ? ic('eye-off') : ic('eye'), it.hidden ? 'Đang ẩn, bấm để hiện' : 'Đang hiện, bấm để ẩn', () => { it.hidden = !it.hidden; changed(); render(); }, { 'data-key': `${p}|hide` }) : null,
      ibtn(ic('chevron-up'), 'Lên', go(-1, 'up'), { 'aria-disabled': i === 0 ? 'true' : null, 'data-key': `${p}|up` }),
      ibtn(ic('chevron-down'), 'Xuống', go(1, 'down'), { 'aria-disabled': i === list.length - 1 ? 'true' : null, 'data-key': `${p}|down` }),
      more.length ? ibtn(ic('ellipsis'), 'Thao tác khác', (e) => openMore(e.currentTarget, more), { 'aria-haspopup': 'true', 'data-key': `${p}|more` }) : null,
    ];
  }
  const moreBox = h('div', { class: 'adm-more', popover: 'auto' });
  document.body.append(moreBox);
  function openMore(from, items) {
    moreBox.replaceChildren(...items.filter(Boolean).map(([text, fn, bad]) => h('button', { type: 'button', class: bad ? 'is-bad' : null, text, onclick: () => { moreBox.hidePopover(); fn(); } })));
    moreBox.showPopover();
    const r = from.getBoundingClientRect(), w = moreBox.offsetWidth, hgt = moreBox.offsetHeight;
    moreBox.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    moreBox.style.top = (r.bottom + 4 + hgt > innerHeight ? Math.max(8, r.top - hgt - 4) : r.bottom + 4) + 'px';
    moreBox.firstElementChild.focus();
  }

  const pageName = (k) => S.schema.titles.find((x) => x.page === k)?.name || (S.data.site.header.nav.find((n) => n.key === k) || {}).label || k;
  // the title and description of every page
  const titlesPanel = () => h('div', { class: 'adm-rows' }, S.schema.titles.map(({ page, path, fields }) => {
    const meta = S.data.pages[page].meta, p = `pages.${page}.meta`;
    return row({ p, it: meta, title: pageName(page), sub: meta.title, body: () => [h('p', { class: 'adm-note font-mono', text: page === '404' ? 'mọi địa chỉ không có trên web' : 'manh.info.vn' + path }), form(() => meta, fields, p)] });
  }));
  const groupSummary = (g) => cut(plain(g.title || g.heading || (Array.isArray(g.items) ? `${g.items.length} mục` : Object.values(g).find((v) => typeof v === 'string') || '')), 90);

  // ---------- generic form ----------
  // get(create) returns the object being edited; with create = true it makes a missing group first
  // fields seldom touched: codes, words for screen readers, hints under the mouse, notices after a press
  const SELDOM = new Set(['key', 'badgeTitle', 'copyToast', 'toast', 'navLabel', 'themeTitle', 'menuTitle', 'coffeeHint', 'websiteTitle', 'githubInfo', 'socialTitle', 'socialInfo', 'imageAlt', 'siteName', 'doneToast', 'noteToast', 'placeNote', 'topic', 'target', 'after']);
  const openedMore = new Set();
  function form(get, fields, path) {
    const draw = (list) => h('div', { class: 'adm-form' }, list.map((f) => fieldRow(get, f, `${path}.${f.name}`)));
    const seldom = fields.filter((f) => SELDOM.has(f.name)), usual = fields.filter((f) => !SELDOM.has(f.name));
    if (!seldom.length || !usual.length) return draw(fields);
    const more = h('details', { class: 'adm-seldom', open: openedMore.has(path), ontoggle: () => { more.open ? openedMore.add(path) : openedMore.delete(path); } }, h('summary', { text: `Ô nâng cao (${seldom.length})` }), draw(seldom));
    return h('div', { class: 'adm-field-set' }, draw(usual), more);
  }

  function fieldRow(get, f, path) {
    const obj = get(false) || {};
    const v = obj[f.name];
    const set = (val) => { get(true)[f.name] = val; changed(); };
    const id = 'f-' + path.replace(/[^\w-]/g, '_');
    const lab = h('label', { for: id, class: 'adm-label', text: label(f) });
    if (f.kind === 'group') {
      const sub = (create) => { const o = get(create); return o ? (create ? (o[f.name] ??= blank(f)) : o[f.name]) : undefined; };
      // a group emptied completely is removed again, like one never filled
      const drop = () => { const o = get(false); if (o && o[f.name] && empty(o[f.name])) { delete o[f.name]; changed(); } };
      return h('fieldset', { class: 'adm-wide adm-set', 'data-path': path, onchange: drop }, h('legend', { text: `${label(f)} (để trống hết thì bỏ)` }), form(sub, f.fields, path));
    }
    if (f.kind === 'list') return h('div', { class: 'adm-wide', 'data-path': path }, h('div', { class: 'adm-label', text: label(f) }), f.hint ? h('p', { class: 'adm-note mb-1', text: f.hint }) : null, listEditor(() => (get(true)[f.name] ??= []), Array.isArray(v) ? v : [], f, path));
    if (f.kind === 'blocks') return h('div', { class: 'adm-wide', 'data-path': path }, h('div', { class: 'adm-label', text: label(f) }), blockList(null, (get(true)[f.name] ??= []), path, true));
    let input;
    const common = { id, 'data-path': path, class: INPUT, disabled: f.readonly };
    if (f.kind === 'bool') {
      input = h('input', { ...common, type: 'checkbox', class: 'h-4 w-4', checked: v === true, onchange: (e) => set(e.target.checked) });
      return h('div', { class: 'flex items-center gap-2' }, input, h('label', { for: id, class: 'text-sm', text: label(f) }));
    }
    if (f.kind === 'number') input = h('input', { ...common, type: 'number', value: v ?? '',
      oninput: (e) => { if (e.target.value !== '') set(Number(e.target.value)); },
      onblur: (e) => { if (e.target.value === '') e.target.value = (get(false) || {})[f.name] ?? ''; } }); // left empty: the old number comes back, not 0
    else if (['icon', 'accent', 'illustration', 'choice'].includes(f.kind)) input = picker(f, v, common, set);
    else if (f.kind === 'image') input = imageField(f, v, path, set);
    else {
      const long = f.kind === 'rich' || String(v || '').length > 80;
      let before = v ?? ''; // the value at the last commit (blur), for what follows a rename
      input = h(long ? 'textarea' : 'input', { ...common, ...(long ? { rows: Math.min(8, Math.max(2, Math.ceil(String(v || '').length / 90))) } : { type: 'text' }), value: v ?? '', maxlength: 5000,
        placeholder: f.kind === 'href' ? 'https://… , mailto:… , #… hoặc /trang-trong-site' : undefined, oninput: (e) => set(e.target.value),
        onchange: (e) => { const was = before; before = e.target.value; committed(path, was, before); } });
    }
    const count = f.max ? h('p', { class: 'text-[11px] mt-1' }) : null;
    if (count) {
      const show = () => { const n = Array.from(input.value).length; count.textContent = `${n}/${f.max} ký tự`; count.classList.toggle('text-rose-700', n > f.max); count.classList.toggle('text-slate-500', n <= f.max); };
      input.addEventListener('input', show); show();
    }
    const hint = f.kind === 'rich' ? h('p', { class: 'text-[11px] text-slate-500 mt-1', text: 'Viết **chữ** để in đậm. Xuống dòng được giữ.' }) : null;
    const files = f.upload ? h('div', { class: 'mt-1' }, btn('Chọn hoặc tải tệp lên', () => openFiles((x) => { input.value = x; input.dispatchEvent(new Event('input')); }, {}))) : null;
    const wide = input.tagName === 'TEXTAREA' || ['icon', 'accent', 'illustration', 'image'].includes(f.kind) || f.max;
    return h('div', wide ? { class: 'adm-wide' } : {}, lab, input, count, files, hint);
  }

  // ---------- uploaded pictures and files (KV, served at /tep/…): stored at once, used on the web only when Saved ----------
  const FILES = API.replace('content', 'files');
  const isPic = (x) => /\.(jpg|png|webp)$/.test(x);
  const PIC = 'shrink-0 w-28 h-16 rounded-lg overflow-hidden flex items-center justify-center border border-slate-200 bg-slate-100';
  const thumb = (v) => h('span', { class: PIC }, !v ? h('span', { class: 'text-slate-400 text-xs', text: '—' })
    : v.startsWith('/') ? (isPic(v) ? h('img', { src: v, alt: '', loading: 'lazy', class: 'w-full h-full object-contain' }) : h('span', { class: 'text-xs font-bold text-slate-600 uppercase', text: v.split('.').pop() })) : preview('illustration', v));
  const kb = (n) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);

  // a photo is drawn again before it is sent: cut to size (share picture, avatar) or at most 2000 px, and without
  // what the phone wrote into it (the place it was taken). PNG and WebP with no size asked are sent as they are.
  async function smaller(file, size) {
    if (!size && !/\.jpe?g$/i.test(file.name)) return file;
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const [w, hgt] = size || [img.width, img.height].map((n) => Math.round(n * Math.min(1, 2000 / Math.max(img.width, img.height))));
    const k = Math.max(w / img.width, hgt / img.height), c = h('canvas', { width: w, height: hgt }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, hgt);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (w - img.width * k) / 2, (hgt - img.height * k) / 2, img.width * k, img.height * k);
    return new File([await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))], file.name.replace(/\.\w+$/, '') + '.jpg');
  }
  async function sendFile(file, size) {
    let body;
    try { body = await smaller(file, size); } catch { return { error: 'Trình duyệt không mở được ảnh này. Đổi sang JPG hoặc PNG rồi tải lại.' }; }
    try {
      const res = await fetch(`${FILES}?name=${encodeURIComponent(body.name)}`, { method: 'POST', body: await body.arrayBuffer() });
      const x = await res.json().catch(() => ({}));
      return res.ok ? { item: x } : { error: x.error || `Lỗi ${res.status}, chưa tải lên được.` };
    } catch { return { error: 'Chưa tải lên được: mất mạng hoặc phiên đăng nhập đã hết hạn.' }; }
  }

  // the list of uploaded files with an upload button; pick: a click on one chooses it (else each has Copy, Open and Delete)
  function filesList({ pick, images, size } = {}) {
    const msg = h('p', { class: 'text-xs text-slate-600', role: 'status', text: 'Đang tải danh sách…' });
    const list = h('div', { class: pick ? 'space-y-2 max-h-[45vh] overflow-y-auto pr-1' : 'space-y-2' });
    let items = [];
    const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('text-rose-700', !!bad); msg.classList.toggle('text-slate-600', !bad); };
    const row = (x) => h('div', { class: 'flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-2' }, thumb(x.href),
      h('div', { class: 'flex-1 min-w-[8rem] text-xs' }, h('div', { class: 'font-semibold break-words', text: x.name }), h('div', { class: 'text-slate-500', text: [kb(x.size), x.at ? new Date(x.at).toLocaleString('vi-VN') : ''].filter(Boolean).join(' · ') })),
      pick ? btn('Dùng tệp này', () => pick(x.href)) : [
        btn('Chép link', async () => { try { await navigator.clipboard.writeText(location.origin + x.href); say('Đã chép link.'); } catch { prompt('Chép link này:', location.origin + x.href); } }),
        btn('Mở', () => window.open(x.href, '_blank', 'noopener')),
        btn('Xóa', async () => {
          if (JSON.stringify(S.data).includes(`"${x.href}"`)) return say(`"${x.name}" đang dùng trong nội dung. Bỏ ở đó, bấm Lưu, rồi xóa.`, true);
          if (!confirm(`Xóa hẳn "${x.name}"? Không lấy lại được; link đã chia sẻ và bản lưu cũ dùng tệp này sẽ thiếu tệp.`)) return;
          try {
            const res = await fetch(FILES + x.href.slice(4), { method: 'DELETE' });
            if (!res.ok) return say((await res.json().catch(() => ({}))).error || `Lỗi ${res.status}, chưa xóa.`, true);
          } catch { return say('Chưa xóa được: mất mạng hoặc phiên đăng nhập đã hết hạn.', true); }
          items = items.filter((y) => y !== x); paint(`Đã xóa "${x.name}".`);
        })]);
    const paint = (t) => { const some = items.filter((x) => !images || isPic(x.href)); list.replaceChildren(...some.map(row)); say(t || (some.length ? `${some.length} tệp.` : 'Chưa có tệp nào.')); };
    const input = h('input', { type: 'file', class: 'hidden', accept: images ? 'image/jpeg,image/png,image/webp' : '.jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip', onchange: async () => {
      const file = input.files[0]; input.value = '';
      if (!file) return;
      up.disabled = true; say(`Đang tải "${file.name}" lên…`);
      const { item, error } = await sendFile(file, size);
      up.disabled = false;
      if (error) return say(error, true);
      items = [item, ...items.filter((x) => x.href !== item.href)];
      paint(`Đã tải "${item.name}" lên.`);
      if (pick) pick(item.href);
    } });
    const up = btn(images ? 'Tải ảnh lên' : 'Tải tệp lên', () => input.click());
    (async () => {
      try {
        const res = await fetch(FILES, { cache: 'no-store' }), body = await res.json();
        if (!res.ok) throw new Error();
        items = [...items, ...body.items.filter((x) => !items.some((y) => y.href === x.href))]; paint();
      } catch { say('Không tải được danh sách tệp (mất mạng hoặc phiên đăng nhập đã hết hạn).', true); }
    })();
    return h('div', { class: 'space-y-3' }, h('div', { class: 'flex flex-wrap items-center gap-3' }, up, input, msg), list);
  }
  function openFiles(pick, { images, size, options = [] }) {
    const choose = (v) => { box.close(); pick(v); };
    openBox(images ? 'Chọn ảnh' : 'Chọn tệp',
      options.length ? h('div', { class: 'space-y-1' }, h('p', { class: 'text-xs font-bold text-slate-600', text: 'Ảnh có sẵn' }),
        h('div', { class: 'flex flex-wrap gap-2' }, options.map((o) => h('button', { type: 'button', title: o, 'aria-label': `Dùng ảnh ${o}`, class: 'rounded-lg hover:ring-2 hover:ring-indigo-500', onclick: () => choose(o) }, thumb(o))))) : null,
      h('p', { class: 'text-xs text-slate-500', text: size ? `Ảnh tải lên được cắt giữa về ${size[0]} × ${size[1]} px. Tệp tải lên ai có link cũng mở được.` : 'Tệp tải lên ai có link cũng mở được: đừng tải tài liệu mật hay có thông tin cá nhân.' }),
      filesList({ pick: choose, images, size }));
  }
  function imageField(f, v, path, set) {
    const el = h('div', { class: 'flex flex-wrap items-center gap-3', 'data-path': path });
    const paint = (x) => el.replaceChildren(thumb(x), btn('Đổi ảnh', () => openFiles((y) => { set(y); paint(y); }, { images: true, size: f.size, options: f.options })));
    paint(v);
    return el;
  }

  const CHOICE_TEXT = { frame: 'Trong khung trang chủ', tab: 'Tab mới', top: 'Cả trang', cards: 'Mỗi số một thẻ', list: 'Danh sách', offers: 'Hàng thẻ dịch vụ', grid: 'Lưới 2 cột' };
  // the site's own drawings sent by the Worker (schema().previews): code constants, never text someone typed
  const fromMarkup = (markup) => { const t = document.createElement('template'); t.innerHTML = markup || ''; return t.content; };
  const drawIcons = () => { if (window.lucide) window.lucide.createIcons(); };
  const PIC_BOX = 'shrink-0 w-28 h-16 rounded-lg overflow-hidden flex items-center justify-center p-1 border border-slate-200';
  function preview(kind, v) {
    const p = S.schema.previews;
    if (!v) return h('span', { class: 'text-slate-400 text-xs', text: '—' });
    if (kind === 'accent') {
      const a = p.accents[v] || { bullet: 'bg-slate-300', pale: 'bg-slate-100 text-slate-500' };
      return h('span', { class: 'flex items-center gap-1.5' }, h('span', { class: `w-4 h-4 rounded-full ${a.bullet}` }), h('span', { class: 'flex rounded-md', style: 'background:#fff' }, h('span', { class: `px-1.5 py-0.5 rounded-md text-[11px] font-bold ${a.pale}`, text: 'Aa' })));
    }
    if (kind === 'illustration') { const pic = p.illustrations[v]; return pic ? fromMarkup(pic.svg) : h('span', { class: 'text-[10px]', text: v }); }
    if (v.startsWith('svg:')) return fromMarkup(p.svgIcons[v]);
    return h('i', { 'data-lucide': v, class: 'w-full h-full' });
  }
  const picBg = (v) => `bg-gradient-to-br ${(S.schema.previews.illustrations[v] || {}).bg || 'from-slate-100 to-slate-200'}`;

  function picker(f, v, common, set) {
    const c = S.schema.choices;
    let opts = f.kind === 'icon' ? ['', ...c.svgIcons, ...c.icons] : f.kind === 'accent' ? ['', ...c.accents] : f.kind === 'illustration' ? ['', ...c.illustrations] : f.options;
    if (v && !opts.includes(v)) opts = [v, ...opts]; // keep a value the list does not know, the Worker reports it
    const sel = h('select', { ...common, onchange: (e) => (f.kind === 'choice' ? set : pick)(e.target.value) }, // a choice has no picture to repaint
      opts.map((o) => h('option', { value: o, text: o === '' ? (f.kind === 'choice' ? '(mặc định)' : '(không có)') : CHOICE_TEXT[o] || o, selected: o === (v ?? '') })));
    if (!['icon', 'illustration', 'accent'].includes(f.kind)) return sel;
    const pic = f.kind === 'illustration', acc = f.kind === 'accent';
    const box = h('button', { type: 'button', title: 'Chọn bằng hình', 'aria-label': `${label(f)}: chọn bằng hình`, 'aria-expanded': 'false',
      onclick: () => { if (!grid.childElementCount) fill(); show(grid.classList.contains('hidden')); drawIcons(); } });
    // the class, not the hidden attribute: Tailwind's display:grid would win over [hidden]
    const show = (on) => { grid.classList.toggle('hidden', !on); box.setAttribute('aria-expanded', String(on)); };
    const paint = (val) => {
      box.className = pic ? `${PIC_BOX} ${picBg(val)}` : `shrink-0 ${acc ? 'w-20' : 'w-10'} h-10 rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-indigo-400 flex items-center justify-center p-2`;
      box.replaceChildren(preview(f.kind, val)); drawIcons();
    };
    const grid = h('div', { class: `hidden mt-2 grid ${pic ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-4 sm:grid-cols-8'} gap-1.5 max-h-72 overflow-y-auto p-2 rounded-xl border border-slate-200 bg-white` });
    // built on first open: 128 icons per picker would slow a page with many icon fields
    const fill = () => grid.append(...opts.filter(Boolean).map((o) => h('button', {
      type: 'button', title: o, onclick: () => { pick(o); show(false); },
      class: `flex flex-col items-center gap-1 rounded-lg p-1.5 text-slate-700 hover:bg-indigo-50 ${o === sel.value ? 'ring-2 ring-indigo-500' : ''}`,
    }, h('span', { class: pic ? `w-full h-14 rounded-md overflow-hidden flex items-center justify-center p-1 ${picBg(o)}` : acc ? 'h-6 flex items-center justify-center' : 'w-6 h-6 flex items-center justify-center' }, preview(f.kind, o)),
    h('span', { class: 'w-full truncate text-center text-[10px]', text: o }))));
    function pick(o) { sel.value = o; set(o); paint(o); grid.replaceChildren(); }
    paint(v);
    return h('div', {}, h('div', { class: 'flex items-center gap-2' }, h('div', { class: 'flex-1 min-w-0' }, sel), box), grid);
  }

  // ---------- what follows a committed edit ----------
  const valueAt = (root, seg) => seg.reduce((cur, k) => (cur == null ? cur : cur[k]), root);
  // the items of the projects and articles blocks of a page (also inside a column group)
  function keyedItems(blocks) {
    return (blocks || []).flatMap((b) => (b && (b.type === 'projects' || b.type === 'articles') ? b.items || [] : []).concat(b && Array.isArray(b.blocks) ? keyedItems(b.blocks) : []));
  }
  // item → { key, href }: its last usable code or page while the box is empty or holds one another item has, so the links
  // follow from there to the next usable one, and never mix with the links of the other item
  const lastGood = new WeakMap();
  function committed(path, was, now) {
    const seg = path.split('.'), name = seg[seg.length - 1];
    const said = [];
    if (name === 'key' || /^site\.tools\.\d+\.href$/.test(path)) {
      const item = valueAt(S.data, seg.slice(0, -1)), siblings = valueAt(S.data, seg.slice(0, -2));
      const kept = lastGood.get(item) || {};
      was = kept[name] ?? was;
      const taken = Array.isArray(siblings) && siblings.some((x) => x !== item && x && x[name] === now);
      // a copy that still shares its page with the original has no links of its own to keep
      if (was && was !== now && (!now.trim() || taken)) {
        lastGood.set(item, { ...kept, [name]: was });
        if (taken) setStatus(`"${now}" đang được mục khác dùng: các link vẫn trỏ tới "${was}".`);
        return;
      }
      delete kept[name];
    }
    if (was === now) return;
    // a tool's new code or page: the links to it follow; a new name: offer to rewrite the words that still say the old one
    const tm = path.match(/^site\.tools\.(\d+)\.(key|href|name)$/);
    if (tm && was) {
      const t = S.data.site.tools[+tm[1]];
      if (tm[2] === 'name') {
        if (now && findText(S.data, was, false).length && confirm(`Đổi tên công cụ "${was}" thành "${now}". Mở Tìm & thay để sửa các chỗ còn ghi tên cũ?`)) openFind(was, now);
      } else {
        const n = retargetTool(S.data, { ...t, [tm[2]]: was }, t);
        if (n) { changed(); said.push(`Đã đổi ${n} link trỏ tới công cụ này theo ${tm[2] === 'key' ? 'mã' : 'đường dẫn'} mới.`); }
      }
    }
    const done = () => { if (said.length) setStatus(said.join(' ')); };
    if (name !== 'key' || !now) return done();
    // a renamed code that is on the web, or that an old code leads to: the old /#… address keeps working
    let from = null, to = null, onWeb = false;
    if (seg[0] === 'site' && seg[1] === 'tools') { from = was; to = now; onWeb = S.base.site.tools.some((t) => t.key === was); }
    if (seg[0] === 'pages' && seg[seg.length - 3] === 'items') {
      const block = valueAt(S.data, seg.slice(0, -3));
      const page = seg[1];
      if (block && (block.type === 'projects' || block.type === 'articles')) { from = `${page}/${was}`; to = `${page}/${now}`; onWeb = keyedItems(S.base.pages[page] && S.base.pages[page].blocks).some((x) => x.key === was); }
    }
    if (to === null) return done();
    if (was && seg[0] === 'pages') { const n = renameHomeLinks(S.data, from, to); if (n) said.push(`Đã đổi ${n} link trỏ tới mã này.`); }
    let map = S.data.redirects || {};
    if (onWeb || Object.values(map).includes(from)) map = addRedirect(map, from, to);
    if (!onWeb) delete map[from]; // a code never seen on the web needs no line
    delete map[to]; // a code in use is not an old code any more
    if (Object.keys(map).length) S.data.redirects = map; else delete S.data.redirects;
    changed();
    if (onWeb && map[from]) said.push(`Đã ghi chuyển hướng #${from} → #${to}: link cũ vẫn mở đúng sau khi Lưu.`);
    done();
  }

  function redirectsPanel() {
    const map = S.data.redirects || {};
    const rows = Object.entries(map).map(([from, to]) => h('div', { class: 'flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2 text-sm', 'data-path': `redirects.${from}` },
      h('code', { class: 'flex-1 min-w-0 break-all', text: `/#${from}  →  /#${to}` }),
      btn('Xóa', () => { delete map[from]; if (!Object.keys(map).length) delete S.data.redirects; changed(); render(); })));
    return card(null, rows.length ? h('div', { class: 'space-y-2' }, rows) : h('p', { class: 'adm-empty', text: 'Chưa có chuyển hướng nào.' }));
  }

  // ---------- lists ----------
  function itemTitle(it) {
    if (it === null || typeof it !== 'object') return String(it);
    return plain(it.title || it.name || it.label || it.q || it.version || it.key || it.value || '');
  }

  function listEditor(getArr, arr, f, path, extra) {
    const named = f.fields[0] && f.fields[0].name;
    const fixed = f.fixed;
    const rows = arr.map((it, i) => {
      const p = `${path}.${i}`;
      const more = [
        fixed ? null : ['Nhân bản', () => {
          const copy = clone(it);
          if (named && 'key' in it) copy.key = uniqueKey(it.key, arr.map((x) => x.key));
          getArr().splice(i + 1, 0, copy); changed(); render();
        }],
        ...(extra ? extra(it, i) : []),
        fixed ? null : ['Xóa', () => { if (confirm(`Xóa mục "${itemTitle(it) || i + 1}"?`)) { getArr().splice(i, 1); changed(); render(); } }, true],
      ].filter(Boolean);
      const tools = rowTools({ p, it, list: arr, i, hide: named, more });
      if (!named) {
        const k = f.fields[0].kind;
        const input = h('input', { type: k === 'number' ? 'number' : 'text', class: INPUT, value: it ?? '', 'aria-label': `${label(f)}, mục ${i + 1}`, 'data-path': p, maxlength: 5000,
          oninput: (e) => { if (k === 'number' && e.target.value === '') return; getArr()[i] = k === 'number' ? Number(e.target.value) : e.target.value; changed(); },
          onblur: (e) => { if (k === 'number' && e.target.value === '') e.target.value = getArr()[i]; } }); // left empty: the old number comes back, not 0
        return h('div', { class: 'adm-line' }, input, h('div', { class: 'adm-row-do' }, tools));
      }
      const sub = plain(it.desc || it.a || it.date || it.year || it.href || '');
      return row({ p, it, title: itemTitle(it) || '(chưa có tên)', sub: cut(typeof sub === 'string' ? sub : '', 90), hidden: it.hidden, list: arr, i, tools, body: () => form(() => it, f.fields, p) });
    });
    const add = fixed ? null : h('button', { type: 'button', class: 'adm-btn adm-add', onclick: () => {
      const it = blankItem(f.fields);
      if (it && typeof it === 'object' && 'key' in it) it.key = uniqueKey('moi', getArr().map((x) => x && x.key)); // a key the save accepts
      getArr().push(it); if (it && typeof it === 'object') S.opened.add(it); changed(); render(); } }, ic('plus'), 'Thêm mục');
    return h('div', { class: 'space-y-2' }, rows.length ? h('div', { class: named ? 'adm-rows' : 'adm-lines' }, rows) : null, add);
  }

  // ---------- blocks ----------
  function blockSummary(b) {
    return plain(b.title || b.heading || b.name || (b.items && b.items[0] && (b.items[0].title || b.items[0].q)) || '');
  }

  function countTypes(page) {
    const n = {};
    for (const b of page.blocks || []) for (const x of [b, ...(b.blocks || [])]) n[x.type] = (n[x.type] || 0) + 1;
    return n;
  }

  const BLOCK_ICONS = { stack: () => ic('square-stack'), profile: () => ic('user-round'), contactCard: () => ic('map-pin'), metrics: () => ic('chart-bar'), text: () => ic('text'), cards: () => ic('layers'), pageTitle: () => ic('heading'), skills: () => ic('gauge'), timeline: () => ic('route'), projects: () => ic('folder-kanban'), resources: () => ic('gift'), articles: () => ic('newspaper'), faq: () => ic('help-circle'), contactForm: () => ic('mail') };
  // page: the section page (for ids and the one-a-page limit; null inside a stack, then the stack's page is found from S.section)
  function blockList(page, blocks, path, inner) {
    const pg = page || S.data.pages[S.section];
    const types = S.schema.blocks;
    const rows = blocks.map((b, i) => {
      const p = `${path}.${i}`;
      const t = types[b.type];
      const more = [
        ['Nhân bản', () => {
          if (S.schema.choices.oneAPage.includes(b.type)) return alert(`Mỗi trang chỉ có một khối "${t.label}".`);
          const copy = clone(b);
          const ids = pageIds(pg);
          copy.id = uniqueKey(b.id, ids);
          for (const x of copy.blocks || []) { x.id = uniqueKey(x.id, [...ids, copy.id]); ids.push(x.id); }
          blocks.splice(i + 1, 0, copy); S.opened.add(copy); changed(); render();
        }],
        ['Xóa', () => { if (confirm(`Xóa khối "${t ? t.label : b.type}${blockSummary(b) ? ' — ' + blockSummary(b) : ''}"?`)) { blocks.splice(i, 1); changed(); render(); } }, true],
      ];
      const width = () => h('div', { class: 'adm-width' }, h('label', { class: 'adm-label', for: `w-${b.id}`, text: 'Độ rộng trên máy tính' }),
        h('select', { id: `w-${b.id}`, class: INPUT, 'data-path': `${p}.width`, onchange: (e) => { b.width = Number(e.target.value); changed(); } },
          S.schema.choices.widths.slice().sort((a, c) => c - a).map((w) => h('option', { value: w, text: WIDTHS[w] || `${w} cột`, selected: Number(b.width ?? 12) === w }))));
      return row({ p, it: b, icon: BLOCK_ICONS[b.type]?.() || ic('layers'), title: blockSummary(b) || (t ? t.label : b.type), sub: [blockSummary(b) && t ? t.label : '', inner ? '' : WIDTHS[b.width ?? 12]].filter(Boolean).join(' · '), hidden: b.hidden, list: blocks, i,
        tools: rowTools({ p, it: b, list: blocks, i, hide: true, more }),
        body: () => [inner ? null : width(), t ? form(() => b, t.fields, p) : null, b.type === 'projects' ? projectTools(b) : null, h('p', { class: 'adm-note', text: `Mã khối: ${b.id}` })].filter(Boolean) });
    });
    const n = countTypes(pg);
    const sel = h('select', { class: INPUT, 'aria-label': 'Loại khối mới' },
      Object.entries(types).filter(([k]) => !(inner && k === 'stack')).map(([k, v]) => h('option', { value: k, text: v.label + (S.schema.choices.oneAPage.includes(k) && n[k] ? ' (trang đã có)' : ''), disabled: S.schema.choices.oneAPage.includes(k) && n[k] > 0 })));
    const add = h('button', { type: 'button', class: 'adm-btn', onclick: () => {
      const type = sel.value, t = types[type];
      const b = { id: uniqueKey(type.toLowerCase(), pageIds(pg)), type, ...(inner ? {} : { width: 12 }), hidden: false, ...blankItem(t.fields) };
      const at = blocks.findIndex((x) => S.opened.has(x));
      blocks.splice(at < 0 ? blocks.length : at + 1, 0, b); S.opened.add(b); changed(); render();
    } }, ic('plus'), 'Thêm khối');
    return h('div', { class: 'space-y-3' }, h('div', { class: 'adm-rows' }, rows), h('div', { class: 'adm-new' }, sel, add,
      inner ? null : h('span', { class: 'adm-note', text: 'Khối mới đặt dưới khối đang mở, không có thì cuối trang.' })));
  }

  // projects: put a project in the Tools menu, so /#<key> opens its page in the home frame
  function projectTools(b) {
    const items = Array.isArray(b.items) ? b.items : [];
    if (!items.length) return null;
    const sel = h('select', { class: 'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm', 'aria-label': 'Dự án' }, items.map((x, i) => h('option', { value: i, text: plain(x.title) || x.key })));
    return h('div', { class: 'adm-tint' },
      h('p', { class: 'text-sm font-bold', text: 'Đưa một dự án vào menu Công cụ' }),
      h('p', { class: 'adm-note', text: 'Tạo mục mới cuối menu Công cụ (mở trong khung trang chủ) và gắn nút "Mở công cụ" trên thẻ dự án.' }),
      h('div', { class: 'flex flex-wrap gap-2' }, sel, btn('Đưa vào menu Công cụ', () => {
        const x = items[+sel.value];
        const tools = S.data.site.tools;
        const key = String(x.key || '').toLowerCase().replace(/[^a-z0-9-]/g, '-');
        if (tools.some((t) => t.key === key)) return alert(`Menu Công cụ đã có mục mã "${key}".`);
        const href = prompt('Đường dẫn trang của công cụ (trang phải có sẵn trên web):', `/tools/${key}/`);
        if (!href) return;
        tools.push({ key, name: plain(x.title), desc: plain(x.desc), icon: x.detailIcon || 'sparkles', href: href.trim(), open: 'frame', hidden: false, updatedAt: '' });
        x.link = { label: 'Mở công cụ', href: `/#${key}` };
        changed(); render();
        setStatus(`Đã thêm "${plain(x.title)}" vào menu Công cụ. Bấm Lưu để đưa lên web.`);
      })));
  }

  // ---------- tools menu ----------
  function toolsEditor() {
    const f = { name: 'tools', kind: 'list', fields: S.schema.site.tool };
    const ed = listEditor(() => S.data.site.tools, S.data.site.tools, { ...f, fixed: true }, 'site.tools', (t, i) => {
      const refs = toolRefs(S.data, t), linked = refs.filter((r) => r.kind !== 'text').length;
      return [
        [t.hidden ? `Ẩn cùng ${linked} mục liên quan` : `Xem ${refs.length} chỗ liên quan`, () => showToolRefs(t)],
        ['Nhân bản', () => { const c = clone(t); c.key = uniqueKey(t.key, S.data.site.tools.map((x) => x.key)); c.updatedAt = ''; S.data.site.tools.splice(i + 1, 0, c); changed(); render(); }],
        ['Xóa', () => deleteTool(t), true],
      ];
    });
    return h('div', { class: 'space-y-2' }, ed, h('button', { type: 'button', class: 'adm-btn adm-add', onclick: () => {
      const t = { key: uniqueKey('cong-cu-moi', S.data.site.tools.map((x) => x.key)), name: 'Công cụ mới', desc: '', icon: 'sparkles', href: '/tools/', open: 'frame', hidden: false, updatedAt: '' };
      S.data.site.tools.push(t); S.opened.add(t); changed(); render();
    } }, ic('plus'), 'Thêm công cụ'));
  }

  const REF_KIND = { item: 'Thẻ / nút / mục menu', link: 'Link', text: 'Chữ nhắc tới (tự sửa)' };
  const refRows = (refs) => h('div', { class: 'space-y-1.5 max-h-[45vh] overflow-y-auto pr-1' }, refs.map((r) => h('div', { class: 'flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs' },
    h('div', { class: 'flex-1 min-w-0' }, h('div', { class: 'font-semibold text-slate-700', text: where(r.path) }), h('div', { class: 'text-slate-500', text: REF_KIND[r.kind] })),
    btn('Mở', () => { box.close(); goTo(r.path); }))));

  // everything on the site that points at a tool: hidden with it on the web, removed with it on request
  function showToolRefs(t) {
    const refs = toolRefs(S.data, t), texts = refs.filter((r) => r.kind === 'text').length;
    openBox(`Chỗ liên quan đến "${t.name}"`,
      h('p', { class: 'text-xs text-slate-500', text: 'Thẻ, nút và link trỏ tới công cụ: khi công cụ bị ẩn thì trên web cũng ẩn theo, hiện lại thì có lại. Chữ nhắc tới công cụ thì phải tự sửa.' }),
      refs.length ? refRows(refs) : h('p', { class: 'text-sm text-slate-600', text: 'Không có chỗ nào khác trỏ tới công cụ này.' }),
      texts ? btn(`Tìm & thay "${t.name}"`, () => openFind(t.name)) : null);
  }

  function deleteTool(t) {
    const refs = toolRefs(S.data, t), linked = refs.filter((r) => r.kind !== 'text'), texts = refs.length - linked.length;
    const remove = (refsToDrop, what) => {
      dropToolRefs(S.data, refsToDrop);
      S.data.site.tools.splice(S.data.site.tools.indexOf(t), 1);
      box.close(); changed(); render();
      setStatus(`Đã xóa công cụ "${t.name}"${what}.${texts ? ` Còn ${texts} chỗ chữ nhắc tới, dùng Tìm & thay để sửa.` : ''} Bấm Lưu để đưa lên web.`);
    };
    if (!linked.length) { if (confirm(`Xóa công cụ "${t.name}"?`)) remove([], ''); return; }
    // only the button: a card keeps its place and loses its link; a button or menu entry that is only that link goes
    const onlyLinks = linked.map((r) => { const v = r.path.split('.').reduce((o, k) => o && o[k], S.data); return r.kind === 'item' && v && v.link ? { path: r.path + '.link', kind: 'link' } : r; });
    openBox(`Xóa công cụ "${t.name}"?`,
      h('p', { class: 'text-sm text-slate-600', text: `Có ${linked.length} mục trỏ tới công cụ này${texts ? ` và ${texts} chỗ chữ nhắc tới (phải tự sửa)` : ''}:` }),
      refRows(refs),
      h('div', { class: 'flex flex-wrap justify-end gap-2' },
        h('button', { type: 'button', class: BTN, text: 'Hủy', onclick: () => box.close() }),
        h('button', { type: 'button', class: BTN, text: 'Chỉ gỡ nút liên kết', onclick: () => remove(onlyLinks, ', gỡ các nút liên kết tới nó') }),
        h('button', { type: 'button', class: 'adm-btn is-bad', text: `Xóa cả ${linked.length} mục liên quan`, onclick: () => remove(linked, ` và ${linked.length} mục liên quan`) })));
  }

  // ---------- save bar ----------
  const status = h('p', { class: 'adm-note', role: 'status' });
  const saveBtn = h('button', { type: 'button', class: MAIN, title: 'Ctrl+S', text: 'Lưu', onclick: () => save() });
  const discardBtn = h('button', { type: 'button', class: BTN, text: 'Hủy', onclick: () => discard(true) });
  const problemsBox = h('div', { class: 'max-h-48 overflow-y-auto space-y-1' });
  const countText = h('b', {});
  const bar = h('div', { class: 'adm-bar' }, problemsBox, h('div', { class: 'adm-bar-in' }, h('div', { class: 'flex-1 min-w-0' }, countText, status), discardBtn, saveBtn));
  const toast = h('div', { class: 'adm-toast', role: 'status' });
  document.body.append(toast);
  let toastTimer = 0;
  function showToast(text, bad) {
    toast.replaceChildren(bad ? ic('circle-alert') : ic('check'), text); toast.classList.toggle('is-bad', !!bad); toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 4000);
  }
  function setStatus(text, error) { status.textContent = text; status.className = error ? 'adm-note text-rose-700 font-semibold' : 'adm-note'; if (error && !bar.isConnected) showToast(text, true); }
  function updateBar() {
    if (!S.data) return;
    const n = dirty();
    countText.textContent = n ? `${n} thay đổi chưa lưu` : 'Không có thay đổi';
    bar.classList.toggle('is-dirty', n > 0);
    discardBtn.disabled = !n;
  }

  function showProblems(list) {
    problemsBox.replaceChildren(...list.map((pb) => h('button', { type: 'button', class: 'block w-full text-left text-xs text-rose-700 hover:underline', text: `• ${pb.msg}${pb.path ? '  (' + where(pb.path) + ')' : ''}`, title: pb.path || null, onclick: () => goTo(pb.path) })));
  }

  function sectionOf(path) {
    const seg = path.split('.');
    return seg[0] === 'redirects' ? 'redirects' : seg[0] === 'site' ? seg[1] : seg[2] === 'text' ? seg[1] : seg[2] === 'meta' || !S.data.pages[seg[1]]?.blocks ? 'titles' : seg[1];
  }
  // open the section and blocks on the way to a field, then focus it
  function goTo(path) {
    if (!path) return;
    const seg = path.split('.');
    S.section = sectionOf(path);
    let cur = S.data;
    for (const k of seg) { if (cur && typeof cur === 'object') S.opened.add(cur); cur = cur == null ? cur : cur[k]; } // blocks and list items on the way
    if (cur && typeof cur === 'object') S.opened.add(cur);
    render();
    requestAnimationFrame(() => {
      let el = null;
      for (let p = path; p && !el; p = p.includes('.') ? p.slice(0, p.lastIndexOf('.')) : '') el = app.querySelector(`[data-path="${CSS.escape(p)}"]`);
      if (!el) return;
      for (let d = el.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
      el.scrollIntoView({ block: 'center' });
      const target = el.matches('input,select,textarea') ? el : el.querySelector('input,select,textarea');
      if (target) target.focus();
      el.classList.add('ring-2', 'ring-rose-500');
    });
  }

  // put another copy (a saved one, a backup) in the editor; it reaches the web only when saved
  function useCopy(data, note, msg) {
    const n = dirty();
    if (n && !confirm(`Bỏ ${n} thay đổi chưa lưu để nạp bản này?`)) return false;
    S.data = fillPages(clone(data), S.base); S.note = note; S.opened = new WeakSet();
    showProblems([]); changed(); render(); setStatus(msg);
    return true;
  }

  const when = (t) => new Date(t).toLocaleString('vi-VN');

  // ---------- preview beside the form ----------
  // The copy being edited goes to the Worker, which builds the site's pages from it under /admin/xem-truoc/; an article is drawn by /api/admin/tin/xem
  const SIZES = [[() => ic('smartphone'), 'Khổ điện thoại', 375], [() => ic('tablet'), 'Khổ máy tính bảng', 768], [() => ic('monitor'), 'Khổ máy tính', 1280]];
  const kept = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* not kept */ } return null; };
  let size = Number(kept('admin-preview-size')) || (WIDE.matches ? 768 : 375), frame = null, shownAt = '', sent = '', previewTimer = 0;
  S.preview = WIDE.matches && kept('admin-preview') !== 'off';
  const stage = h('div', { class: 'adm-stage' });
  const sizeBtns = SIZES.map(([icon, name, w]) => ibtn(icon(), name, () => { size = w; kept('admin-preview-size', w); fit(); }));
  const pane = h('aside', { class: 'adm-prev', 'aria-label': 'Xem trước' },
    h('div', { class: 'adm-prev-head' }, h('b', { text: 'Xem trước' }), ...sizeBtns,
      ibtn(ic('sun'), 'Đổi Sáng / Tối của bản xem trước (đổi cả giao diện của site trên máy này, như nút trên site)', () => {
        const w = frame?.contentWindow, root = w?.document.documentElement;
        if (!root) return;
        const dark = !root.classList.contains('dark');
        w.MNT ? w.MNT.setSiteTheme(dark ? 'dark' : 'light') : root.classList.toggle('dark', dark);
      }),
      ibtn(ic('refresh-cw'), 'Cập nhật bản xem trước', () => { sent = ''; refreshPreview(0); news.redraw(0); }),
      ibtn(ic('x'), 'Đóng bản xem trước', () => showPreview(false))),
    stage);
  function fit() {
    sizeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(SIZES[i][2] === size)));
    const k = Math.min(1, stage.clientWidth / size);
    for (const f of stage.children) Object.assign(f.style, { width: size + 'px', height: stage.clientHeight / k + 'px', transform: `scale(${k})`, left: Math.max(0, (stage.clientWidth - size) / 2) + 'px' });
  }
  new ResizeObserver(fit).observe(stage);

  // what the pane shows for the section on screen: a page of the site, 'bai-viet' for the article in the form, or null
  function target() {
    const k = S.section, page = S.schema.titles.find((x) => x.page === k);
    if (k === 'bai-viet') return news.editing() ? k : null;
    if (k === 'notFound') return '404.html';
    if (['header', 'footer', 'coffee', 'tools', 'titles'].includes(k)) return 'index.html';
    return page ? page.file || page.path.slice(1) : null;
  }
  function showPreview(on) {
    S.preview = on;
    if (WIDE.matches) kept('admin-preview', on ? 'on' : 'off');
    render();
  }
  function placePreview() {
    const at = target(), on = !!at && S.preview;
    app.classList.toggle('has-preview', on);
    if (!on) { stage.replaceChildren(); frame = null; shownAt = ''; return; }
    if (at === shownAt) return;
    shownAt = at;
    if (at === 'bai-viet') { stage.replaceChildren(); frame = null; news.redraw(0); } else refreshPreview(0, true);
  }
  // wait: let a run of typing end first. The new page is laid over the old one when it is ready, at the same place
  function refreshPreview(wait, moved) {
    clearTimeout(previewTimer);
    if (!shownAt || shownAt === 'bai-viet') return;
    previewTimer = setTimeout(async () => {
      const at = shownAt, now = JSON.stringify(S.data);
      if (now === sent && !moved) return;
      if (now !== sent) { if (!(await sendDraft())) return; sent = now; }
      if (at !== shownAt || at === 'bai-viet') return;
      const old = frame, f = frame = h('iframe', { title: 'Xem trước trang', src: '/admin/xem-truoc/' + at });
      f.addEventListener('load', () => {
        if (f !== frame) return f.remove();
        if (old && !moved) f.contentWindow.scrollTo({ top: old.contentWindow?.scrollY || 0, behavior: 'instant' });
        for (const x of [...stage.children]) if (x !== f) x.remove();
      }, { once: true });
      stage.prepend(f); fit();
    }, wait);
  }
  // the article as the Worker drew it (every text escaped there); no script runs in this frame
  const ARTICLE = '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><link rel="stylesheet" href="/css/style.css"><link rel="stylesheet" href="/css/tailwind.css"><style>body{padding:1rem}a,button{pointer-events:none}</style></head><body class="text-slate-800 dark:text-slate-100 antialiased"><main class="space-y-4"></main></body></html>';
  function showArticle(html) {
    if (shownAt !== 'bai-viet') return;
    const draw = (f) => {
      const main = f.contentDocument.querySelector('main');
      main.innerHTML = html;
      for (const i of main.querySelectorAll('[data-lucide]')) { const svg = ic(i.dataset.lucide); svg.setAttribute('class', i.className); i.replaceWith(svg); }
    };
    if (frame) return draw(frame);
    frame = h('iframe', { title: 'Xem trước bài viết', sandbox: 'allow-same-origin', srcdoc: ARTICLE, onload: (e) => { if (e.target === frame) draw(frame); } });
    stage.replaceChildren(frame); fit();
  }
  async function sendDraft() {
    try {
      const res = await fetch(API.replace('content', 'draft'), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: S.data }) });
      if (res.ok) return true;
      setStatus(`Chưa xem trước được: ${(await res.json().catch(() => ({}))).error || 'lỗi ' + res.status}`, true);
    } catch { setStatus('Chưa xem trước được: mất mạng hoặc phiên đăng nhập đã hết hạn.', true); }
    return false;
  }
  // find & replace over the whole site; replacing only changes the copy being edited
  function openFind(needle = '', replacement = '') {
    const q = h('input', { class: INPUT, value: needle, placeholder: 'Tìm chữ…', 'aria-label': 'Tìm' });
    const r = h('input', { class: INPUT, value: replacement, placeholder: 'Thay bằng…', 'aria-label': 'Thay bằng' });
    const cs = h('input', { type: 'checkbox', class: 'mr-1' });
    const list = h('div', { class: 'space-y-1.5 max-h-[50vh] overflow-y-auto pr-1' });
    const done = (n) => { changed(); render(); run(); setStatus(`Đã thay ${n} chỗ. Bấm Lưu để đưa lên web.`); };
    const allBtn = btn('Thay tất cả', () => {
      const paths = [...new Set(findText(S.data, q.value, cs.checked).map((x) => x.path))];
      if (!paths.length || !confirm(`Thay "${q.value}" bằng "${r.value}" ở ${paths.length} ô?`)) return;
      done(paths.reduce((n, p) => n + replaceText(S.data, p, q.value, r.value, cs.checked), 0));
    });
    function run() {
      const hits = q.value ? findText(S.data, q.value, cs.checked) : [];
      allBtn.textContent = `Thay tất cả (${hits.length})`;
      allBtn.disabled = !hits.length;
      list.replaceChildren(...(q.value && !hits.length ? [h('p', { class: 'text-sm text-slate-600', text: 'Không thấy chỗ nào.' })] : []),
        ...hits.slice(0, 300).map((hit) => h('div', { class: 'rounded-lg border border-slate-200 p-2 text-xs flex flex-wrap items-start gap-2' },
          h('div', { class: 'flex-1 min-w-0' }, h('div', { class: 'font-semibold text-slate-700', text: where(hit.path) }),
            h('div', { class: 'text-slate-600 break-words' }, '…' + hit.before, h('mark', { text: hit.match }), hit.after + '…')),
          btn('Thay ô này', () => done(replaceText(S.data, hit.path, q.value, r.value, cs.checked))),
          btn('Mở', () => { box.close(); goTo(hit.path); }))));
    }
    q.addEventListener('input', run);
    cs.addEventListener('change', run);
    openBox('Tìm & thay trên toàn website',
      h('div', { class: 'grid sm:grid-cols-2 gap-2' }, q, r),
      h('div', { class: 'flex flex-wrap items-center gap-3 text-xs' }, h('label', { class: 'flex items-center' }, cs, 'Phân biệt hoa/thường'), allBtn,
        h('span', { class: 'text-slate-500', text: 'Thay xong vẫn là bản nháp, phải bấm Lưu.' })),
      list);
    run();
    q.focus();
  }

  // backup: the copy on the web as a .json file, and loading such a file back into the editor
  function downloadBackup() {
    const stamp = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace('T', '-').replace(':', '');
    const blob = new Blob([JSON.stringify({ kind: 'manh.info.vn content', savedAt: S.savedAt, data: S.base }, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `manh-info-vn-noi-dung-${stamp}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setStatus(dirty() ? 'Đã tải bản đang dùng trên web (chưa gồm các thay đổi chưa lưu).' : 'Đã tải bản sao lưu.');
  }
  const backupInput = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden', onchange: async () => {
    const file = backupInput.files[0];
    backupInput.value = '';
    if (!file) return;
    const refuse = () => setStatus('Tệp không phải bản sao lưu nội dung của trang này.', true);
    if (file.size > 512 * 1024) return refuse();
    let x;
    try { x = JSON.parse(await file.text()); } catch { return refuse(); }
    if (x && x.data && !x.pages) x = x.data; // the wrapper downloadBackup writes
    x = fillPages(x, S.base);
    if (!looksLikeContent(x, S.base)) return refuse();
    useCopy(x, `Nạp bản sao lưu ${file.name}`.slice(0, 200), `Đã nạp ${file.name}. Xem thay đổi rồi bấm Lưu để đưa lên web.`);
  } });
  app.after(backupInput);
  function backupPanel() {
    const list = h('div', {}, h('p', { class: 'adm-note', text: 'Đang tải lịch sử…' }));
    historyRows().then((x) => list.replaceChildren(x));
    return [
      card('Lịch sử lưu (20 lần gần nhất)', h('p', { class: 'adm-note', text: 'Nạp một bản cũ vào ô sửa, xem lại thay đổi rồi bấm Lưu để đưa nó lên web. Bản đang dùng vẫn còn trong lịch sử.' }), list),
      card('Sao lưu', h('p', { class: 'adm-note', text: 'Tải nội dung đang dùng trên web về máy thành một tệp, hoặc nạp lại tệp đã tải. Không gồm bài viết và ảnh đã tải lên.' }),
        h('div', { class: 'flex flex-wrap gap-2' }, btn('Tải bản sao lưu', downloadBackup), btn('Nạp bản sao lưu', () => backupInput.click()))),
      card('Tìm và thay', h('p', { class: 'adm-note', text: 'Sửa một chữ ở mọi chỗ trên website cùng lúc.' }), h('div', {}, btn('Mở Tìm và thay', () => openFind()))),
    ];
  }
  async function historyRows() {
    let items;
    try {
      const res = await fetch(API.replace('content', 'history'), { headers: { Accept: 'application/json' }, cache: 'no-store' });
      items = (await res.json()).items;
      if (!res.ok || !Array.isArray(items)) throw new Error();
    } catch { return h('p', { class: 'text-sm text-rose-700', role: 'alert', text: 'Không tải được lịch sử lưu (mất mạng hoặc phiên đăng nhập đã hết hạn).' }); }
    const take = async (x) => {
      let body;
      try { body = await (await fetch(`${API.replace('content', 'history')}/${encodeURIComponent(x.savedAt)}`, { cache: 'no-store' })).json(); } catch { /* below */ }
      if (!body || !body.data) return setStatus((body && body.error) || 'Không tải được bản lưu này.', true);
      useCopy(body.data, `Khôi phục bản lưu lúc ${when(x.savedAt)}`, `Đã nạp bản lưu lúc ${when(x.savedAt)}. Xem thay đổi rồi bấm Lưu để đưa lên web.`);
    };
    return items.length
      ? h('ul', { class: 'adm-arts' }, items.map((x) => h('li', { class: 'adm-art' },
        h('div', { class: 'adm-art-text' }, h('p', { class: 'adm-art-title', text: when(x.savedAt) + (x.savedAt === S.savedAt ? ' (đang dùng)' : '') }),
          h('p', { class: 'adm-note break-words', text: [x.email, x.changes != null ? `${x.changes} thay đổi` : '', x.note].filter(Boolean).join(' · ') })),
        x.savedAt === S.savedAt ? null : btn('Nạp bản này để sửa', () => take(x)))))
      : h('p', { class: 'adm-empty', text: 'Chưa có lần lưu nào.' });
  }

  // back to the copy on the web: the server's latest one (another tab may have saved since)
  async function discard(ask) {
    const n = dirty();
    if (saveBtn.disabled) return false; // a save is on its way
    if (!n || (ask && !confirm(`Bỏ ${n} thay đổi chưa lưu? Không lấy lại được.`))) return false;
    await load(false);
    if (dirty()) return false; // could not reach the server: the changes and their draft are still there
    dropDraft();
    S.note = ''; // a note made for a restored or loaded copy goes with it
    showProblems([]);
    setStatus(`Đã hủy ${n} thay đổi.`);
    return true;
  }

  // leaving a section with unsaved changes: save, drop them, or stay
  const dialog = h('dialog', { class: 'rounded-2xl p-0 w-[min(92vw,26rem)] shadow-2xl backdrop:bg-slate-900/50' });
  app.after(dialog);

  // one window for the bigger tools (changes before saving, history, find & replace, preview)
  const box = h('dialog', { class: 'rounded-2xl p-0 w-[min(96vw,48rem)] shadow-2xl backdrop:bg-slate-900/50' });
  app.after(box);
  function openBox(title, ...kids) {
    box.onclose = null;
    box.style.width = '';
    box.replaceChildren(h('div', { class: 'p-5 space-y-4' },
      h('div', { class: 'flex items-center gap-2' }, h('h2', { class: 'flex-1 font-extrabold text-base', text: title }), btn('Đóng', () => box.close())),
      ...kids));
    if (!box.open) box.showModal();
  }

  // "Dự án › Khối Dự án "Các dự án" › Studio › Tiêu đề": where a path of the content is, in the words of the page
  const sectionNames = () => Object.fromEntries(sections());
  function where(path, root = S.data, names = sectionNames()) {
    const seg = path.split('.'), out = [];
    if (seg[0] === 'site') out.push(names[seg[1] === 'tools' ? 'tools' : seg[1]] || seg[1]);
    else if (seg[0] === 'pages') out.push(pageName(seg[1]));
    else out.push(seg[0] === 'redirects' ? `Chuyển hướng mã › #${seg[1]}` : seg[0]);
    let cur = root && root[seg[0]] && root[seg[0]][seg[1]];
    // the fields of the part we are in, for their labels
    let fields = seg[0] === 'pages' ? [{ name: 'meta', kind: 'group', label: 'Tiêu đề và mô tả', fields: S.schema.site.meta }, { name: 'text', kind: 'group', label: 'Nội dung', fields: S.schema.texts[seg[1]] || [] }] : seg[1] === 'tools' ? null : S.schema.site[seg[1]];
    let itemFields = seg[1] === 'tools' ? S.schema.site.tool : null;
    for (const k of seg.slice(2)) {
      if (Array.isArray(cur) && /^\d+$/.test(k)) {
        const it = cur[+k];
        if (it && it.type && S.schema.blocks[it.type]) {
          out.push(`Khối ${S.schema.blocks[it.type].label}${blockSummary(it) ? ' "' + blockSummary(it) + '"' : ''}`);
          fields = S.schema.blocks[it.type].fields;
        } else { out.push(cut(it == null ? '' : itemTitle(it), 60) || `Mục ${+k + 1}`); fields = itemFields; }
      } else if (seg[0] !== 'redirects') {
        const f = (fields || []).find((x) => x.name === k);
        if (k !== 'blocks') out.push(f ? label(f) : k === 'hidden' ? 'Ẩn' : S.schema.labels[k] || k);
        itemFields = f && f.fields && f.fields[0] && f.fields[0].name ? f.fields : null;
        fields = f && f.kind === 'group' ? f.fields : null;
      }
      cur = cur == null ? cur : cur[k];
    }
    return out.join(' › ');
  }
  const shown = (v) => (v === undefined || v === '' ? '(trống)' : typeof v === 'boolean' ? (v ? 'Có' : 'Không') : typeof v === 'object' ? itemTitle(v) || 'một mục' : plain(String(v)));
  const cut = (s, n = 160) => (Array.from(s).length > n ? Array.from(s).slice(0, n).join('') + '…' : s);

  // the window shown by Save: every change, then a note; resolves to the note, or null to go back to editing
  function reviewChanges(diffs) {
    return new Promise((resolve) => {
      let answered = false;
      const done = (v) => { if (answered) return; answered = true; box.close(); resolve(v); };
      const note = h('input', { class: INPUT, maxlength: '200', value: S.note, placeholder: 'Ghi chú (không bắt buộc), ví dụ: đổi giá cà phê', 'aria-label': 'Ghi chú' });
      const rows = diffs.map((d) => {
        const root = d.kind === 'remove' ? S.base : S.data;
        const body = d.kind === 'edit'
          ? [h('div', { class: 'line-through text-rose-700', text: cut(shown(d.before)) }), h('div', { class: 'text-emerald-700', text: cut(shown(d.after)) })]
          : [h('div', { class: d.kind === 'add' ? 'text-emerald-700' : d.kind === 'remove' ? 'text-rose-700' : 'text-slate-600', text: d.kind === 'add' ? `Thêm: ${cut(shown(d.after))}` : d.kind === 'remove' ? `Xóa: ${cut(shown(d.before))}` : 'Đổi thứ tự' })];
        const to = d.kind === 'remove' ? d.path.slice(0, d.path.lastIndexOf('.')) : d.path;
        return h('button', { type: 'button', class: 'block w-full text-left rounded-lg border border-slate-200 p-2 text-xs space-y-0.5 hover:bg-slate-100', title: 'Mở chỗ này để sửa', onclick: () => { done(null); goTo(to); } },
          h('div', { class: 'font-semibold text-slate-700', text: where(d.path, root) }), ...body);
      });
      openBox(`Xem trước khi lưu: ${diffs.length} thay đổi`,
        h('div', { class: 'space-y-2 max-h-[50vh] overflow-y-auto pr-1' }, rows),
        note,
        h('div', { class: 'flex flex-wrap justify-end gap-2' },
          h('button', { type: 'button', class: BTN, text: 'Quay lại sửa', onclick: () => done(null) }),
          h('button', { type: 'button', class: MAIN, text: 'Lưu lên web', onclick: () => done(note.value.trim()) })));
      box.onclose = () => done(null); // Esc or Đóng
      note.focus();
    });
  }
  function askLeave(n, to) {
    let done;
    const answer = new Promise((r) => { done = r; });
    const choice = (text, value, cls) => h('button', { type: 'button', value, class: `adm-btn ${cls}`, text, onclick: () => { dialog.close(); done(value); } });
    dialog.oncancel = () => done('stay'); // Esc
    dialog.replaceChildren(h('div', { class: 'p-5 space-y-4' },
      h('h2', { class: 'font-extrabold text-base', text: 'Lưu thay đổi?' }),
      h('p', { class: 'text-sm text-slate-600', text: `Bạn có ${n} thay đổi chưa lưu. Lưu lên web trước khi sang "${to}"?` }),
      h('div', { class: 'flex flex-wrap justify-end gap-2' },
        choice('Ở lại', 'stay', ''),
        choice('Không lưu', 'discard', 'is-bad'),
        choice('Có, lưu', 'save', 'is-main'))));
    dialog.showModal();
    dialog.querySelector('[value="save"]').focus();
    return answer;
  }

  const news = newsSection({ h, btn, card, ic, INPUT, toast: showToast, refresh: () => { if (NEWS.includes(S.section)) render(); }, pickPicture: (pick) => openFiles(pick, { images: true }),
    previewOn: () => S.preview && shownAt === 'bai-viet', preview: showArticle, counted: (n) => { if (n.draft !== waiting) { waiting = n.draft; drawMenu(); } },
    go: (key) => { S.section = key; render(); scrollTo(0, 0); } });
  // true when the section is on screen
  async function switchTo(key) {
    openMenuList(false);
    if (key === S.section && !news.editing()) return true;
    // back from a section opened meanwhile (Mở in Tìm & thay): the article is still in the form
    if (key !== 'bai-viet' || key === S.section) {
      if (news.dirty() && !confirm('Bài viết đang sửa chưa lưu. Bỏ phần chưa lưu?')) return false;
      news.leave();
    }
    const n = dirty();
    if (n && key !== S.section) {
      const to = (sections().find(([k]) => k === key) || [])[1] || key;
      const pick = await askLeave(n, to);
      if (pick === 'stay' || !(await (pick === 'save' ? save(false) : discard(false)))) return false;
    }
    if (!WIDE.matches) S.preview = false; // there it covers the form
    S.section = key; render(); window.scrollTo(0, 0);
    return true;
  }

  // true when saved; ask: false when the leave dialog already asked
  async function save(ask = true) {
    if (!S.data || saveBtn.disabled) return false; // a save is on its way: a second one would only meet a 409
    const n = dirty();
    if (!n) { setStatus('Chưa có thay đổi nào để lưu.'); return true; }
    if (ask) {
      const note = await reviewChanges(diffContent(S.base, S.data));
      if (note === null) return false;
      S.note = note;
    }
    const acc = S.data.site.coffee.account;
    if (acc !== S.base.site.coffee.account) {
      const again = prompt(`Bạn vừa đổi số tài khoản nhận tiền Mời cà phê thành ${acc}.\nGõ lại số tài khoản để xác nhận:`);
      if (again === null) return false;
      if (again.trim() !== acc) { setStatus('Số tài khoản gõ lại không khớp, chưa lưu.', true); return false; }
    }
    saveBtn.disabled = true;
    setStatus('Đang lưu…');
    const sent = clone(S.data);
    try {
      const res = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: S.version, data: sent, note: S.note }) });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        // the answer holds the copy that went live (KV may still read the old one for a while), and what was typed since stays
        const typed = !same(sent, S.data);
        S.version = body.version; S.savedAt = body.savedAt; S.base = body.data;
        for (const t of S.data.site.tools) { const x = body.data.site.tools.find((y) => y.key === t.key); if (x) t.updatedAt = x.updatedAt; }
        for (const [k, pg] of Object.entries(body.data.pages)) if (pg.updatedAt && S.data.pages[k]) S.data.pages[k].updatedAt = pg.updatedAt;
        dropDraft();
        S.note = '';
        showProblems([]);
        if (typed) changed(); else render();
        showToast('Lưu thành công');
        setStatus(`Đã lưu lúc ${new Date(body.savedAt).toLocaleTimeString('vi-VN')}. Web đổi trong khoảng 1 phút.${typed ? ' Phần vừa gõ trong lúc lưu chưa lên web, bấm Lưu lần nữa.' : ''}`);
        return !typed;
      }
      if (res.status === 400 && body.problems) { showProblems(body.problems); return setStatus(body.error || 'Còn lỗi, chưa lưu.', true); }
      if (res.status === 409) {
        setStatus(body.error, true);
        problemsBox.replaceChildren(h('div', { class: 'flex flex-wrap items-center gap-2 text-xs text-rose-700' }, 'Bản đang sửa vẫn được giữ trong máy này.',
          btn('Tải bản mới nhất (bỏ thay đổi của tab này)', async () => { await load(false); if (!dirty()) { dropDraft(); problemsBox.replaceChildren(); } }), // not loaded: the draft and this choice stay
          btn('Ghi đè bản trên web bằng bản này', overwrite)));
        return;
      }
      if (res.status === 403) return setStatus('Phiên đăng nhập đã hết hạn. Tải lại trang để đăng nhập (bản đang sửa vẫn được giữ trong máy).', true);
      setStatus(body.error || `Lỗi ${res.status}, chưa lưu.`, true);
    } catch {
      // an expired Access login answers with a redirect to its sign-in page, which fetch cannot follow: it lands here too
      setStatus('Chưa lưu: mất mạng hoặc phiên đăng nhập đã hết hạn. Tải lại trang để đăng nhập lại; bản đang sửa vẫn được giữ trong máy này.', true);
    } finally {
      saveBtn.disabled = false;
      if (document.activeElement === document.body) saveBtn.focus({ preventScroll: true }); // the button of the review window is gone
    }
    return false;
  }

  // after a 409: save this tab's copy over the newer one on the web (that one stays in the history)
  async function overwrite() {
    if (!confirm('Bản trên web (vừa lưu ở tab hoặc máy khác) sẽ bị thay bằng bản đang sửa ở đây. Bản kia vẫn còn trong lịch sử lưu. Ghi đè?')) return;
    let body;
    try { body = await (await fetch(API, { headers: { Accept: 'application/json' }, cache: 'no-store' })).json(); } catch { return setStatus('Không đọc được bản trên web, chưa ghi đè.', true); }
    if (!body.version) return setStatus(body.error || 'Không đọc được bản trên web, chưa ghi đè.', true);
    S.version = body.version; S.base = body.data;
    problemsBox.replaceChildren(); updateBar();
    save(); // the review now lists what this copy changes on the web, the other tab's edits included
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (bar.isConnected && !document.querySelector('dialog[open]')) save(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { e.preventDefault(); if (NARROW.matches) openMenuList(true); search.focus(); search.select(); }
  });
  window.addEventListener('beforeunload', (e) => { if (news.dirty()) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('beforeunload', (e) => { if (S.data && dirty()) { keepDraft(); e.preventDefault(); e.returnValue = ''; } }); // keepDraft: what was typed in the last half second too

  app.className = 'adm-shell'; // the title bar is in admin/index.html
  mainBox.append(bar);
  app.append(side, mainBox, pane);
  load(true);
})();
