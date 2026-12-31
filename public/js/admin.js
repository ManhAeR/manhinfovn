// Trang quản trị nội dung (/admin). Đọc nội dung + mô tả trường từ GET /api/admin/content, dựng form theo mô tả đó,
// lưu bằng PUT /api/admin/content (Worker kiểm tra lại mọi thứ: src/admin/validate.js). Chữ người sửa nhập chỉ được gán bằng
// .value / textContent, không bao giờ qua innerHTML.
import { renameHomeLinks, diffContent, looksLikeContent, fillPages, findText, replaceText, addRedirect, toolRefs, dropToolRefs, retargetTool, leftDrafts } from './admin-lib.js';
import { newsSection } from './admin-tin.js';

(() => {
  'use strict';
  const API = '/api/admin/content';
  // each open tab keeps its own draft, and holds a lock with the same name while it is open: a draft without a lock was left by a closed tab
  const DRAFT = `admin-draft:${crypto.randomUUID()}`;
  navigator.locks?.request(DRAFT, () => new Promise(() => {}));
  const WIDTHS = { 12: '12 cột (toàn hàng)', 8: '8 cột (2/3)', 7: '7 cột', 6: '6 cột (1/2)', 5: '5 cột', 4: '4 cột (1/3)' };
  const S = { version: null, data: null, base: null, schema: null, section: 'header', opened: new WeakSet(), note: '' };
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
  const BTN = 'px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40';
  const btn = (text, onclick, extra = {}) => h('button', { type: 'button', class: BTN, text, onclick, ...extra });
  const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';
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
  function sections() {
    const navLabel = (k) => (S.data.site.header.nav.find((n) => n.key === k) || {}).label || k;
    return [
      ['bai-viet', 'Bài viết'], ['header', 'Thanh trên'], ['titles', 'Tiêu đề trình duyệt'], ['tools', 'Menu Công cụ'], ['footer', 'Chân trang'], ['coffee', 'Mời cà phê'], ['notFound', 'Trang 404'],
      ...S.schema.choices.sections.map((k) => [k, navLabel(k)]),
      ...Object.keys(S.schema.texts).map((k) => [k, `Trang ${pageName(k)}`]),
      ['files', 'Ảnh & tệp'], ['redirects', 'Chuyển hướng mã'],
    ];
  }

  function render() {
    const inNav = !!document.activeElement?.closest('#admin-app nav');
    const nav = h('nav', { class: 'flex md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-2 md:pb-0 md:w-52 shrink-0', 'aria-label': 'Các phần' },
      sections().map(([key, text]) => h('button', {
        type: 'button', text, 'aria-current': key === S.section ? 'page' : null,
        class: `whitespace-nowrap text-left px-3 py-2 rounded-lg border text-sm font-semibold ${key === S.section ? 'border-transparent bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`,
        onclick: () => switchTo(key),
      })));
    const panel = h('main', { class: 'flex-1 min-w-0 space-y-4' }, sectionPanel(S.section));
    app.replaceChildren(
      h('div', { class: 'flex flex-col md:flex-row gap-4' }, nav, panel),
      S.section === 'bai-viet' ? '' : bar, // an article has its own buttons
    );
    // on a phone the sections are one row that scrolls sideways: keep the one in use in sight, and the keyboard on it
    const on = nav.querySelector('[aria-current]');
    if (on) nav.scrollLeft += on.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - on.offsetWidth) / 2;
    if (on && inNav) on.focus({ preventScroll: true });
    updateBar();
    drawIcons();
  }

  function card(title, ...kids) {
    return h('section', { class: 'rounded-2xl bg-white border border-slate-200 p-4 space-y-3' }, title ? h('h2', { class: 'font-bold text-base', text: title }) : null, ...kids);
  }

  function sectionPanel(key) {
    const s = S.data.site, F = S.schema.site;
    if (key === 'header') return card('Thanh trên', form(() => s.header, F.header, 'site.header'));
    if (key === 'tools') return card('Menu Công cụ', h('p', { class: 'text-xs text-slate-500', text: '"Trong khung trang chủ": chỉ trang trong site, mở ở /#mã. "Tab mới": cho link ngoài (https://…).' }), toolsEditor());
    if (key === 'footer') return card('Chân trang', form(() => s.footer, F.footer, 'site.footer'));
    if (key === 'coffee') return card('Mời cà phê', h('p', { class: 'text-xs text-amber-700', text: 'Đổi số tài khoản thì khi Lưu phải gõ lại số mới để xác nhận.' }), form(() => s.coffee, F.coffee, 'site.coffee'));
    if (key === 'notFound') return card('Trang 404', form(() => s.notFound, F.notFound, 'site.notFound'));
    if (key === 'redirects') return redirectsPanel();
    if (key === 'titles') return titlesPanel();
    if (key === 'files') return filesPanel();
    if (key === 'bai-viet') return news.panel();
    if (S.schema.texts[key]) return S.schema.texts[key].map((g) => card(g.label, form((create) => (create ? (S.data.pages[key].text[g.name] ??= {}) : S.data.pages[key].text[g.name]), g.fields, `pages.${key}.text.${g.name}`)));
    const page = S.data.pages[key];
    return card('Các khối', blockList(page, page.blocks, `pages.${key}.blocks`, false));
  }
  const pageName = (k) => S.schema.titles.find((x) => x.page === k)?.name || (S.data.site.header.nav.find((n) => n.key === k) || {}).label || k;
  // the title and description of every page, each under a drawing of its browser tab
  function titlesPanel() {
    return [
      card('Tiêu đề trình duyệt', h('p', { class: 'text-xs text-slate-500', text: 'Tiêu đề hiện trên tab trình duyệt, trên Google và khi chia sẻ link. Nên dưới 60 ký tự, dài hơn dễ bị cắt; mô tả nên dưới 160. Facebook/Zalo có thể còn giữ bản xem trước cũ của link một thời gian.' })),
      ...S.schema.titles.map(({ page, path, fields }) => {
        const meta = () => S.data.pages[page].meta;
        const tab = h('span', { class: 'truncate text-xs font-medium text-slate-700', text: meta().title });
        const el = card(pageName(page),
          h('p', { class: 'text-[11px] text-slate-500 font-mono', text: page === '404' ? 'mọi địa chỉ không có trên web' : 'manh.info.vn' + path }),
          h('div', { class: 'flex items-center gap-2 w-60 max-w-full rounded-t-lg border border-b-0 border-slate-300 bg-slate-100 px-3 py-2', 'aria-hidden': 'true' }, h('img', { src: '/favicon.svg', alt: '', class: 'w-4 h-4 shrink-0' }), tab),
          form(meta, fields, `pages.${page}.meta`));
        el.addEventListener('input', () => { tab.textContent = meta().title; });
        return el;
      }),
    ];
  }

  // ---------- generic form ----------
  // get(create) returns the object being edited; with create = true it makes a missing group first
  function form(get, fields, path) {
    return h('div', { class: 'space-y-3' }, fields.map((f) => fieldRow(get, f, `${path}.${f.name}`)));
  }

  function fieldRow(get, f, path) {
    const obj = get(false) || {};
    const v = obj[f.name];
    const set = (val) => { get(true)[f.name] = val; changed(); };
    const id = 'f-' + path.replace(/[^\w-]/g, '_');
    const lab = h('label', { for: id, class: 'block text-xs font-bold text-slate-600 mb-1', text: label(f) });
    if (f.kind === 'group') {
      const sub = (create) => { const o = get(create); return o ? (create ? (o[f.name] ??= blank(f)) : o[f.name]) : undefined; };
      // a group emptied completely is removed again, like one never filled
      const drop = () => { const o = get(false); if (o && o[f.name] && empty(o[f.name])) { delete o[f.name]; changed(); } };
      return h('fieldset', { class: 'rounded-xl border border-slate-200 p-3 space-y-3', 'data-path': path, onchange: drop }, h('legend', { class: 'px-1 text-xs font-bold text-slate-600', text: `${label(f)} (để trống hết thì bỏ)` }), form(sub, f.fields, path));
    }
    if (f.kind === 'list') return h('div', { 'data-path': path }, h('div', { class: 'text-xs font-bold text-slate-600 mb-1', text: label(f) }), f.hint ? h('p', { class: 'text-[11px] text-slate-500 mb-1', text: f.hint }) : null, listEditor(() => (get(true)[f.name] ??= []), Array.isArray(v) ? v : [], f, path));
    if (f.kind === 'blocks') return h('div', { 'data-path': path }, h('div', { class: 'text-xs font-bold text-slate-600 mb-1', text: label(f) }), blockList(null, (get(true)[f.name] ??= []), path, true));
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
    return h('div', {}, lab, input, count, files, hint);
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
  const filesPanel = () => card('Ảnh & tệp',
    h('p', { class: 'text-xs text-slate-500', text: 'Ảnh JPG, PNG, WebP và tệp PDF, Word, Excel, PowerPoint, ZIP, mỗi tệp tối đa 10 MB. Tải lên là có link ngay, ai có link đều mở được: đừng tải tài liệu mật hay có thông tin cá nhân. Ảnh JPG được thu về tối đa 2000 px và bỏ vị trí chụp.' }), filesList());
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
    return card('Chuyển hướng mã',
      h('p', { class: 'text-xs text-slate-500', text: 'Đổi mã một công cụ, dự án hay bài viết đã có trên web thì mã cũ được ghi ở đây, để link cũ (đã chia sẻ) tự mở mã mới. Xóa một dòng thì link cũ đó không còn chuyển.' }),
      rows.length ? h('div', { class: 'space-y-2' }, rows) : h('p', { class: 'text-sm text-slate-600', text: 'Chưa có chuyển hướng nào.' }));
  }

  // ---------- lists ----------
  function itemTitle(it) {
    if (it === null || typeof it !== 'object') return String(it);
    return plain(it.title || it.name || it.label || it.q || it.version || it.key || it.value || '');
  }

  function moveIn(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; changed(); render(); }

  function listEditor(getArr, arr, f, path, extra) {
    const named = f.fields[0] && f.fields[0].name;
    const fixed = f.fixed;
    const rows = arr.map((it, i) => {
      const p = `${path}.${i}`;
      const tools = h('div', { class: 'flex flex-wrap gap-1' },
        btn('↑', () => moveIn(getArr(), i, -1), { disabled: i === 0, 'aria-label': 'Lên' }),
        btn('↓', () => moveIn(getArr(), i, 1), { disabled: i === arr.length - 1, 'aria-label': 'Xuống' }),
        named ? btn(it.hidden ? 'Hiện' : 'Ẩn', () => { it.hidden = !it.hidden; changed(); render(); }) : null,
        fixed ? null : btn('Nhân bản', () => {
          const copy = clone(it);
          if (named && 'key' in it) copy.key = uniqueKey(it.key, arr.map((x) => x.key));
          getArr().splice(i + 1, 0, copy); changed(); render();
        }),
        fixed ? null : btn('Xóa', () => { if (confirm(`Xóa mục "${itemTitle(it) || i + 1}"?`)) { getArr().splice(i, 1); changed(); render(); } }),
        extra ? extra(it, i) : null);
      if (!named) {
        const k = f.fields[0].kind;
        const input = h('input', { type: k === 'number' ? 'number' : 'text', class: INPUT, value: it ?? '', 'data-path': p, maxlength: 5000,
          oninput: (e) => { if (k === 'number' && e.target.value === '') return; getArr()[i] = k === 'number' ? Number(e.target.value) : e.target.value; changed(); },
          onblur: (e) => { if (k === 'number' && e.target.value === '') e.target.value = getArr()[i]; } }); // left empty: the old number comes back, not 0
        return h('div', { class: 'flex flex-col sm:flex-row gap-2 sm:items-center' }, input, tools);
      }
      return h('details', { class: `rounded-xl border ${it.hidden ? 'border-dashed border-slate-300 opacity-70' : 'border-slate-200'} bg-slate-50`, 'data-path': p, open: S.opened.has(it) },
        h('summary', { class: 'cursor-pointer px-3 py-2 text-sm font-semibold flex flex-wrap items-center gap-2' },
          h('span', { class: 'w-full sm:w-auto sm:flex-1 min-w-0 truncate', text: `${i + 1}. ${itemTitle(it) || '(chưa có tên)'}${it.hidden ? ' — đang ẩn' : ''}` }), tools),
        h('div', { class: 'p-3 pt-1' }, form(() => it, f.fields, p)));
    });
    const add = fixed ? null : btn('+ Thêm mục', () => {
      const it = blankItem(f.fields);
      if (it && typeof it === 'object' && 'key' in it) it.key = uniqueKey('moi', getArr().map((x) => x && x.key)); // a key the save accepts
      getArr().push(it); if (it && typeof it === 'object') S.opened.add(it); changed(); render(); });
    const list = h('div', { class: 'space-y-2' }, rows, add);
    list.addEventListener('toggle', (e) => { const d = e.target; if (d.tagName !== 'DETAILS') return; const i = +d.dataset.path.split('.').pop(); const it = arr[i]; if (it && typeof it === 'object') d.open ? S.opened.add(it) : S.opened.delete(it); }, true);
    return list;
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

  // page: the section page (for ids and the one-a-page limit; null inside a stack, then the stack's page is found from S.section)
  function blockList(page, blocks, path, inner) {
    const pg = page || S.data.pages[S.section];
    const types = S.schema.blocks;
    const rows = blocks.map((b, i) => {
      const p = `${path}.${i}`;
      const t = types[b.type];
      const head = h('div', { class: 'flex flex-wrap items-center gap-2' },
        h('button', { type: 'button', class: 'w-full sm:w-auto sm:flex-1 min-w-0 text-left text-sm font-semibold truncate', 'aria-expanded': String(S.opened.has(b)),
          text: `${i + 1}. ${t ? t.label : b.type}${blockSummary(b) ? ' — ' + blockSummary(b) : ''}${b.hidden ? ' (đang ẩn)' : ''}`,
          onclick: () => { S.opened.has(b) ? S.opened.delete(b) : S.opened.add(b); render(); } }),
        inner ? null : h('select', { class: 'rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs', 'aria-label': 'Độ rộng trên máy tính', 'data-path': `${p}.width`,
          onchange: (e) => { b.width = Number(e.target.value); changed(); } },
          S.schema.choices.widths.slice().sort((a, c) => c - a).map((w) => h('option', { value: w, text: WIDTHS[w] || `${w} cột`, selected: Number(b.width ?? 12) === w }))),
        btn(S.opened.has(b) ? 'Đóng' : 'Sửa', () => { S.opened.has(b) ? S.opened.delete(b) : S.opened.add(b); render(); }),
        btn(b.hidden ? 'Hiện' : 'Ẩn', () => { b.hidden = !b.hidden; changed(); render(); }),
        btn('↑', () => moveIn(blocks, i, -1), { disabled: i === 0, 'aria-label': 'Lên' }),
        btn('↓', () => moveIn(blocks, i, 1), { disabled: i === blocks.length - 1, 'aria-label': 'Xuống' }),
        btn('Nhân bản', () => {
          if (S.schema.choices.oneAPage.includes(b.type)) return alert(`Mỗi trang chỉ có một khối "${t.label}".`);
          const copy = clone(b);
          const ids = pageIds(pg);
          copy.id = uniqueKey(b.id, ids);
          for (const x of copy.blocks || []) { x.id = uniqueKey(x.id, [...ids, copy.id]); ids.push(x.id); }
          blocks.splice(i + 1, 0, copy); S.opened.add(copy); changed(); render();
        }),
        btn('Xóa', () => { if (confirm(`Xóa khối "${t ? t.label : b.type}${blockSummary(b) ? ' — ' + blockSummary(b) : ''}"?`)) { blocks.splice(i, 1); changed(); render(); } }));
      const body = S.opened.has(b) && t ? h('div', { class: 'pt-3 space-y-3' },
        h('p', { class: 'text-[11px] text-slate-500', text: `Mã khối: ${b.id}` }),
        form(() => b, t.fields, p),
        b.type === 'projects' ? projectTools(b) : null) : null;
      return h('div', { class: `rounded-xl border ${b.hidden ? 'border-dashed border-slate-300 opacity-70' : 'border-slate-200'} bg-slate-50 p-3`, 'data-path': p }, head, body);
    });
    const n = countTypes(pg);
    const sel = h('select', { class: 'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm', 'aria-label': 'Loại khối mới' },
      Object.entries(types).filter(([k]) => !(inner && k === 'stack')).map(([k, v]) => h('option', { value: k, text: v.label + (S.schema.choices.oneAPage.includes(k) && n[k] ? ' (trang đã có)' : ''), disabled: S.schema.choices.oneAPage.includes(k) && n[k] > 0 })));
    const add = btn('+ Thêm khối', () => {
      const type = sel.value, t = types[type];
      const b = { id: uniqueKey(type.toLowerCase(), pageIds(pg)), type, ...(inner ? {} : { width: 12 }), hidden: false, ...blankItem(t.fields) };
      const at = blocks.findIndex((x) => S.opened.has(x));
      blocks.splice(at < 0 ? blocks.length : at + 1, 0, b); S.opened.add(b); changed(); render();
    });
    return h('div', { class: 'space-y-2' }, rows, h('div', { class: 'flex flex-wrap items-center gap-2 pt-1' }, sel, add,
      h('span', { class: 'text-[11px] text-slate-500', text: inner ? '' : 'Khối mới đặt dưới khối đang mở, không có thì cuối trang.' })));
  }

  // projects: put a project in the Tools menu, so /#<key> opens its page in the home frame
  function projectTools(b) {
    const items = Array.isArray(b.items) ? b.items : [];
    if (!items.length) return null;
    const sel = h('select', { class: 'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm', 'aria-label': 'Dự án' }, items.map((x, i) => h('option', { value: i, text: plain(x.title) || x.key })));
    return h('div', { class: 'rounded-xl border border-indigo-200 bg-indigo-50 p-3 space-y-2' },
      h('p', { class: 'text-xs font-bold text-indigo-800', text: 'Đưa một dự án vào menu Công cụ' }),
      h('p', { class: 'text-[11px] text-indigo-800', text: 'Tạo mục mới cuối menu Công cụ (mở trong khung trang chủ) và gắn nút "Mở công cụ" trên thẻ dự án.' }),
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
        btn('Sửa', (e) => { const d = e.target.closest('details'); d.open = !d.open; }),
        btn(t.hidden ? `Ẩn cùng ${linked} mục liên quan` : `Liên quan (${refs.length})`, () => showToolRefs(t)),
        btn('Nhân bản', () => { const c = clone(t); c.key = uniqueKey(t.key, S.data.site.tools.map((x) => x.key)); c.updatedAt = ''; S.data.site.tools.splice(i + 1, 0, c); changed(); render(); }),
        btn('Xóa', () => deleteTool(t)),
      ];
    });
    return h('div', { class: 'space-y-2' }, ed, btn('+ Thêm công cụ', () => {
      const t = { key: uniqueKey('cong-cu-moi', S.data.site.tools.map((x) => x.key)), name: 'Công cụ mới', desc: '', icon: 'sparkles', href: '/tools/', open: 'frame', hidden: false, updatedAt: '' };
      S.data.site.tools.push(t); S.opened.add(t); changed(); render();
    }));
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
        h('button', { type: 'button', class: 'px-3 py-2 rounded-xl text-sm font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100', text: 'Hủy', onclick: () => box.close() }),
        h('button', { type: 'button', class: 'px-3 py-2 rounded-xl text-sm font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100', text: 'Chỉ gỡ nút liên kết', onclick: () => remove(onlyLinks, ', gỡ các nút liên kết tới nó') }),
        h('button', { type: 'button', class: 'px-3 py-2 rounded-xl text-sm font-bold bg-rose-600 text-white hover:bg-rose-700', text: `Xóa cả ${linked.length} mục liên quan`, onclick: () => remove(linked, ` và ${linked.length} mục liên quan`) })));
  }

  // ---------- save bar ----------
  const status = h('p', { class: 'w-full min-h-4 text-right text-xs text-slate-600', role: 'status' });
  const saveBtn = h('button', { type: 'button', class: 'px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-50', text: 'Lưu (Ctrl+S)', onclick: () => save() });
  const discardBtn = h('button', { type: 'button', class: 'px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40', text: 'Hủy thay đổi', onclick: () => discard(true) });
  const problemsBox = h('div', { class: 'max-h-48 overflow-y-auto space-y-1' });
  const bar = h('div', { class: 'fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 backdrop-blur px-4 py-3 space-y-2' },
    problemsBox, h('div', { class: 'flex flex-wrap items-center gap-3 max-w-6xl mx-auto' }, h('div', { class: 'flex flex-wrap gap-1.5 w-full sm:w-auto' }, btn('Xem trước', openPreview), btn('Tìm & thay', () => openFind()), btn('Lịch sử', showHistory), btn('Tải bản sao lưu', downloadBackup), btn('Nạp bản sao lưu', () => backupInput.click())),
      h('div', { class: 'w-full sm:w-auto sm:flex-1 sm:min-w-0 space-y-1.5' }, h('div', { class: 'flex flex-wrap justify-end gap-3' }, discardBtn, saveBtn), status)));
  const toast = h('div', { class: 'adm-toast', role: 'status' });
  document.body.append(toast);
  let toastTimer = 0;
  function showToast(text) {
    toast.textContent = text; toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 4000);
  }
  function setStatus(text, error) { status.textContent = text; status.className = `w-full min-h-4 text-right text-xs ${error ? 'text-rose-700 font-semibold' : 'text-slate-600'}`; }
  function updateBar() {
    if (!S.data) return;
    const n = dirty();
    saveBtn.textContent = n ? `Lưu ${n} thay đổi (Ctrl+S)` : 'Lưu (Ctrl+S)';
    discardBtn.disabled = !n;
  }

  function showProblems(list) {
    problemsBox.replaceChildren(...list.map((pb) => h('button', { type: 'button', class: 'block w-full text-left text-xs text-rose-700 hover:underline', text: `• ${pb.msg}${pb.path ? '  (' + where(pb.path) + ')' : ''}`, title: pb.path || null, onclick: () => goTo(pb.path) })));
  }

  // open the section and blocks on the way to a field, then focus it
  function goTo(path) {
    if (!path) return;
    const seg = path.split('.');
    S.section = seg[0] === 'redirects' ? 'redirects' : seg[0] === 'site' ? seg[1] : seg[2] === 'text' ? seg[1] : seg[2] === 'meta' || !S.data.pages[seg[1]]?.blocks ? 'titles' : seg[1];
    let cur = S.data;
    for (const k of seg) { if (cur && typeof cur === 'object') S.opened.add(cur); cur = cur == null ? cur : cur[k]; } // blocks and list items on the way
    if (cur && typeof cur === 'object') S.opened.add(cur);
    render();
    requestAnimationFrame(() => {
      let el = null;
      for (let p = path; p && !el; p = p.includes('.') ? p.slice(0, p.lastIndexOf('.')) : '') el = app.querySelector(`[data-path="${CSS.escape(p)}"]`);
      if (!el) return;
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

  // preview: the copy being edited goes to KV "draft", the Worker builds the site's pages from it under /admin/xem-truoc/
  const SIZES = [['Điện thoại', 375], ['Máy tính bảng', 768], ['Máy tính', 1280]];
  async function sendDraft() {
    try {
      const res = await fetch(API.replace('content', 'draft'), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: S.data }) });
      if (res.ok) return true;
      setStatus(`Chưa xem trước được: ${(await res.json().catch(() => ({}))).error || 'lỗi ' + res.status}`, true);
    } catch { setStatus('Chưa xem trước được: mất mạng hoặc phiên đăng nhập đã hết hạn.', true); }
    return false;
  }
  async function openPreview() {
    if (!(await sendDraft())) return;
    const names = Object.fromEntries(sections());
    const pages = [['index.html', 'Trang chủ'], ...S.schema.choices.sections.map((k) => [`index.html#${k}`, names[k]]), ...S.schema.titles.filter((x) => S.schema.texts[x.page]).map((x) => [x.path.slice(1), pageName(x.page)]), ['404.html', 'Trang 404']];
    const sel = h('select', { class: 'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm', 'aria-label': 'Trang' }, pages.map(([v, t]) => h('option', { value: v, text: t })));
    sel.value = S.section === 'notFound' ? '404.html' : S.schema.texts[S.section] ? S.schema.titles.find((x) => x.page === S.section).path.slice(1) : S.schema.choices.sections.includes(S.section) ? `index.html#${S.section}` : 'index.html';
    let width = innerWidth < 640 ? 375 : 1280;
    const frame = h('iframe', { title: 'Xem trước trang', class: 'absolute left-0 top-0 border-0 bg-white origin-top-left' });
    const stage = h('div', { class: 'relative overflow-hidden rounded-lg border border-slate-300 h-[70vh] mx-auto max-w-full' }, frame);
    const fit = () => {
      const k = Math.min(1, (stage.parentElement.clientWidth - 2) / width); // the room around, not the stage itself (it takes the width set here)
      frame.style.width = width + 'px';
      frame.style.height = stage.clientHeight / k + 'px';
      frame.style.transform = `scale(${k})`;
      stage.style.width = k < 1 ? '' : width + 'px';
    };
    const go = () => { frame.src = '/admin/xem-truoc/' + sel.value; };
    const siteTheme = (t) => frame.contentWindow.MNT?.setSiteTheme(t); // the site's own switch (js/main.js): kept until 6:00 or 18:00, followed by every open page
    const sizeBtns = SIZES.map(([t, w]) => btn(`${t} ${w}`, () => { width = w; paint(); fit(); }));
    const paint = () => sizeBtns.forEach((b, i) => b.classList.toggle('ring-2', SIZES[i][1] === width));
    sel.addEventListener('change', go);
    openBox('Xem trước (bản đang sửa, chưa lưu)',
      h('div', { class: 'flex flex-wrap items-center gap-2' }, sel, ...sizeBtns,
        btn('Sáng', () => siteTheme('light')), btn('Tối', () => siteTheme('dark')),
        btn('Cập nhật', async () => { if (await sendDraft()) { try { frame.contentWindow.location.reload(); } catch { go(); } } }),
        btn('Mở tab mới', () => window.open(frame.src, '_blank', 'noopener'))),
      h('p', { class: 'text-[11px] text-slate-500', text: 'Sáng/Tối cũng đổi giao diện của site trên máy này đến 6 giờ hoặc 18 giờ kế tiếp, như nút đổi giao diện trên site.' }),
      stage);
    box.style.width = 'min(98vw, 90rem)';
    paint(); go();
    requestAnimationFrame(fit);
    const watch = new ResizeObserver(fit);
    watch.observe(stage.parentElement);
    box.addEventListener('close', () => watch.disconnect(), { once: true });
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
  async function showHistory() {
    let items;
    try {
      const res = await fetch(API.replace('content', 'history'), { headers: { Accept: 'application/json' }, cache: 'no-store' });
      items = (await res.json()).items;
      if (!res.ok || !Array.isArray(items)) throw new Error();
    } catch { return setStatus('Không tải được lịch sử lưu (mất mạng hoặc phiên đăng nhập đã hết hạn).', true); }
    const take = async (x) => {
      let body;
      try { body = await (await fetch(`${API.replace('content', 'history')}/${encodeURIComponent(x.savedAt)}`, { cache: 'no-store' })).json(); } catch { /* below */ }
      if (!body || !body.data) return setStatus((body && body.error) || 'Không tải được bản lưu này.', true);
      if (useCopy(body.data, `Khôi phục bản lưu lúc ${when(x.savedAt)}`, `Đã nạp bản lưu lúc ${when(x.savedAt)}. Xem thay đổi rồi bấm Lưu để đưa lên web.`)) box.close();
    };
    openBox('Lịch sử lưu (20 lần gần nhất)',
      h('p', { class: 'text-xs text-slate-500', text: 'Nạp một bản cũ vào ô sửa, xem lại thay đổi rồi bấm Lưu để đưa nó lên web. Bản đang dùng vẫn còn trong lịch sử.' }),
      items.length
        ? h('div', { class: 'space-y-2 max-h-[60vh] overflow-y-auto pr-1' }, items.map((x) => h('div', { class: 'rounded-lg border border-slate-200 p-2 text-xs flex flex-wrap items-center gap-2' },
          h('div', { class: 'flex-1 min-w-0' },
            h('div', { class: 'font-semibold', text: when(x.savedAt) + (x.savedAt === S.savedAt ? ' (đang dùng)' : '') }),
            h('div', { class: 'text-slate-600 break-words', text: [x.email, x.changes != null ? `${x.changes} thay đổi` : '', x.note].filter(Boolean).join(' · ') })),
          x.savedAt === S.savedAt ? null : btn('Nạp bản này để sửa', () => take(x)))))
        : h('p', { class: 'text-sm text-slate-600', text: 'Chưa có lần lưu nào.' }));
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
  function where(path, root = S.data) {
    const seg = path.split('.'), out = [];
    const names = Object.fromEntries(sections());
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
          h('button', { type: 'button', class: 'px-3 py-2 rounded-xl text-sm font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100', text: 'Quay lại sửa', onclick: () => done(null) }),
          h('button', { type: 'button', class: 'px-3 py-2 rounded-xl text-sm font-bold bg-indigo-600 text-white hover:bg-indigo-700', text: 'Lưu lên web', onclick: () => done(note.value.trim()) })));
      box.onclose = () => done(null); // Esc or Đóng
      note.focus();
    });
  }
  function askLeave(n, to) {
    let done;
    const answer = new Promise((r) => { done = r; });
    const choice = (text, value, cls) => h('button', { type: 'button', value, class: `px-3 py-2 rounded-xl text-sm font-bold ${cls}`, text, onclick: () => { dialog.close(); done(value); } });
    dialog.oncancel = () => done('stay'); // Esc
    dialog.replaceChildren(h('div', { class: 'p-5 space-y-4' },
      h('h2', { class: 'font-extrabold text-base', text: 'Lưu thay đổi?' }),
      h('p', { class: 'text-sm text-slate-600', text: `Bạn có ${n} thay đổi chưa lưu. Lưu lên web trước khi sang "${to}"?` }),
      h('div', { class: 'flex flex-wrap justify-end gap-2' },
        choice('Ở lại', 'stay', 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'),
        choice('Không lưu', 'discard', 'border border-rose-300 bg-white text-rose-700 hover:bg-rose-50'),
        choice('Có, lưu', 'save', 'bg-indigo-600 text-white hover:bg-indigo-700'))));
    dialog.showModal();
    dialog.querySelector('[value="save"]').focus();
    return answer;
  }

  const news = newsSection({ h, btn, card, INPUT, toast: showToast, refresh: () => { if (S.section === 'bai-viet') render(); }, pickPicture: (pick) => openFiles(pick, { images: true }) });
  async function switchTo(key) {
    if (key === S.section) return;
    if (news.dirty() && !confirm('Bài viết đang sửa chưa lưu. Bỏ phần chưa lưu?')) return;
    news.leave();
    const n = dirty();
    if (n) {
      const to = (sections().find(([k]) => k === key) || [])[1] || key;
      const pick = await askLeave(n, to);
      if (pick === 'stay' || !(await (pick === 'save' ? save(false) : discard(false)))) return;
    }
    S.section = key; render(); window.scrollTo(0, 0);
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
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (S.section !== 'bai-viet' && !document.querySelector('dialog[open]')) save(); }
  });
  window.addEventListener('beforeunload', (e) => { if (news.dirty()) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('beforeunload', (e) => { if (S.data && dirty()) { keepDraft(); e.preventDefault(); e.returnValue = ''; } }); // keepDraft: what was typed in the last half second too

  app.className = 'max-w-6xl mx-auto px-4 pb-40'; // the title bar is in admin/index.html
  app.append(bar);
  load(true);
})();
