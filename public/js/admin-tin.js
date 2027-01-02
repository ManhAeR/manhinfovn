// Phần "Bài viết" của trang quản trị: tổng quan, danh sách, sửa, xem trước, đăng, gỡ bài (API /api/admin/tin, src/news/api.js).
// Bài lưu riêng, không nằm trong nội dung site, nên có nút Lưu riêng. Chữ của bài chỉ gán bằng .value / textContent.
import { fold } from './admin-lib.js';

const API = '/api/admin/tin';
const FIELDS = ['title', 'summary', 'body', 'category', 'tags', 'sources'];
const TABS = [['draft', 'Chờ duyệt', 'Không có bài nào chờ duyệt.'], ['planned', 'Hẹn giờ', 'Chưa hẹn giờ bài nào.'], ['published', 'Trên web', 'Chưa có bài nào trên web.'], ['removed', 'Đã gỡ hoặc bỏ', 'Chưa gỡ hay bỏ bài nào.']];

// a planned article is "published" with its time still to come
export const stateOf = (x, now = Date.now()) => (x.status === 'published' && Date.parse(x.published_at) > now ? 'planned' : x.status);

// how many articles in each state, what the assistant puts on the web today in Viet Nam, planned for later today included (as the Worker counts), reads of what is on the web
export function tallies(items, now = Date.now()) {
  const n = { draft: 0, planned: 0, published: 0, removed: 0, today: 0, views: 0 };
  const midnight = Math.floor((now + 7 * 3600e3) / 864e5) * 864e5 - 7 * 3600e3;
  for (const x of items) {
    const state = stateOf(x, now);
    n[state]++;
    const at = Date.parse(x.published_at); // a draft has none
    if (x.ai && at >= midnight && at < midnight + 864e5) n.today++;
    if (state === 'published') n.views += x.views;
  }
  return n;
}

// "Tên nguồn | https://…", one a line; a bare link gets its host as the name
export const sourceLines = (sources) => sources.map((s) => `${s.title} | ${s.url}`).join('\n');
export function readSources(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const own = /^(.*?)[|\s]*(\/tin\/[a-z0-9-]+)$/.exec(l); // an article of this site, in the weekly round-up
    if (own && !l.includes('://')) return { title: own[1] || own[2], url: own[2] };
    const at = l.search(/(^|[|\s])https?:\/\/\S+$/i);
    if (at < 0) return { title: l, url: '' };
    const url = l.slice(at).replace(/^[|\s]+/, '');
    let host = url;
    try { host = new URL(url).hostname; } catch { /* the Worker says what is wrong with it */ }
    return { title: l.slice(0, at).replace(/[|\s]+$/, '') || host, url };
  });
}

// a button over the text: put "text" in place of from…to, then select start…end
export function mark(value, a, b, kind) {
  const picked = value.slice(a, b);
  if (kind === 'bold') {
    if (picked && value.slice(a - 2, a) === '**' && value.slice(b, b + 2) === '**') return { from: a - 2, to: b + 2, text: picked, start: a - 2, end: b - 2 };
    const word = picked || 'chữ đậm';
    return { from: a, to: b, text: `**${word}**`, start: a + 2, end: a + 2 + word.length };
  }
  if (kind === 'link') {
    const head = `[${picked || 'chữ hiện ra'}](`;
    return { from: a, to: b, text: `${head}https://)`, start: a + head.length, end: a + head.length + 8 };
  }
  // the signs at the start of whole lines
  const from = value.lastIndexOf('\n', a - 1) + 1, next = value.indexOf('\n', b), to = next < 0 ? value.length : next;
  const sign = (i) => ({ h2: '## ', ul: '- ', ol: `${i + 1}. `, quote: '> ' })[kind];
  const text = value.slice(from, to).split('\n').map((l, i) => sign(i) + l).join('\n');
  return a === b ? { from, to, text, start: a + sign(0).length, end: a + sign(0).length } : { from, to, text, start: from, end: from + text.length };
}

// previewOn(): is the pane beside the form open; preview(html): what it shows; counted(numbers): for the menu; go(section)
export function newsSection({ h, btn, card, ic, INPUT, toast, refresh, pickPicture, previewOn, preview, counted, go }) {
  const show = { q: '', cat: '', tab: '' }; // what the list is narrowed to
  let cur = null, base = '', cats = {}, last = null; // cur: the form as typed; base: the same when it was last saved; last: the newest answer to the list
  const form = (a) => ({ title: a.title, summary: a.summary, body: a.body, category: a.category, tags: a.tags.join(', '), sources: sourceLines(a.sources) });
  const typed = () => JSON.stringify(FIELDS.map((k) => cur.form[k]));
  const dirty = () => !!cur && typed() !== base;
  const open = (a) => { cur = { id: a.id, slug: a.slug, status: stateOf(a), at: a.published_at, pinned: a.pinned, views: a.views, reason: a.reason, ai: a.ai, updated_at: a.updated_at, form: form(a) }; base = typed(); };
  const close = () => { cur = null; refresh(); };
  const MAIN = 'adm-btn is-main';

  // the answer, or { error }: a lost login answers with a page, not JSON
  async function call(path, method = 'GET', body) {
    try {
      const res = await fetch(API + path, { method, headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), cache: 'no-store' });
      const data = await res.json();
      return res.ok ? data : { error: data.error || `Lỗi ${res.status}.`, problems: data.problems };
    } catch { return { error: 'Không kết nối được (mất mạng hoặc phiên đăng nhập đã hết hạn).' }; }
  }

  const day = (iso) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const number = (n) => n.toLocaleString('vi-VN');

  // a box filled from the list: with the last answer at once, then with a new one if what it shows (used) changed: drawing again empties its inputs
  function fromList(draw, used = (r) => r) {
    const box = h('div', { class: 'space-y-4' }, h('p', { class: 'text-sm text-slate-600', text: 'Đang tải danh sách bài…' }));
    const fill = (r) => { cats = r.categories; box.replaceChildren(...draw(r).filter(Boolean)); };
    if (last) fill(last);
    call('').then((r) => {
      if (r.error) return box.replaceChildren(h('p', { class: 'text-sm text-rose-700', role: 'alert', text: r.error }), btn('Thử lại', refresh));
      const same = last && JSON.stringify(used(last)) === JSON.stringify(used(r));
      last = r; if (!same) fill(r); counted?.(tallies(r.items));
    });
    return box;
  }

  async function edit(id) { const a = await call('/' + id); if (a.error) return toast(a.error); open(a); show.tab = stateOf(a); go ? go('bai-viet') : refresh(); }
  function write() {
    if (!Object.keys(cats).length) return toast('Đợi danh sách tải xong rồi bấm lại.');
    open({ title: '', summary: '', body: '', category: Object.keys(cats)[0], tags: [], sources: [], status: 'draft', ai: 0 }); go ? go('bai-viet') : refresh();
  }
  const writeBtn = () => h('button', { type: 'button', class: MAIN, onclick: write }, ic('plus'), 'Viết bài mới');

  function row(x) {
    const state = stateOf(x), when = x.published_at ? `${state === 'planned' ? 'hẹn' : 'đăng'} ${day(x.published_at)}` : `tạo ${day(x.created_at)}`;
    return h('li', { class: 'adm-art' },
      h('span', { class: 'adm-cat', 'data-cat': x.category, text: cats[x.category]?.name || x.category }),
      h('div', { class: 'adm-art-text' }, h('p', { class: 'adm-art-title', text: x.title }),
        h('p', { class: 'adm-note', text: [x.ai === 2 ? 'AI soạn và duyệt' : x.ai ? 'AI soạn' : 'Tự viết', when, x.pinned ? 'đang ghim' : ''].filter(Boolean).join(' · ') }),
        x.reason ? h('p', { class: 'adm-note', text: `Lý do bỏ: ${x.reason}` }) : null),
      state === 'published' ? h('span', { class: 'adm-reads', text: `${number(x.views)} lượt đọc` }) : null,
      h('div', { class: 'adm-art-do' },
        state === 'published' ? btn(x.pinned ? 'Bỏ ghim' : 'Ghim', async () => { const a = await call(`/${x.id}/pin`, 'PUT', { on: !x.pinned }); toast(a.error || (x.pinned ? 'Đã bỏ ghim.' : 'Đã ghim lên đầu trang chủ.')); refresh(); }) : null,
        btn(x.status === 'draft' ? 'Đọc và duyệt' : 'Mở', () => edit(x.id))));
  }

  function list() {
    return fromList((r) => {
      const has = tallies(r.items);
      show.tab ||= has.draft ? 'draft' : 'published';
      const groups = h('div', {}), tabs = h('div', { class: 'adm-tabs', role: 'group', 'aria-label': 'Trạng thái bài' });
      const draw = () => {
        const words = fold(show.q).split(/\s+/).filter(Boolean);
        const hits = r.items.filter((x) => (!show.cat || x.category === show.cat) && words.every((w) => fold([x.title, ...x.tags].join(' ')).includes(w)));
        const n = tallies(hits), items = hits.filter((x) => stateOf(x) === show.tab), narrowed = show.q || show.cat;
        tabs.replaceChildren(...TABS.map(([key, name]) => h('button', { type: 'button', 'aria-pressed': String(key === show.tab), onclick: () => { show.tab = key; draw(); } }, name, h('b', { text: n[key] }))));
        groups.replaceChildren(items.length ? h('ul', { class: 'adm-arts' }, items.map(row)) : h('p', { class: 'adm-empty', text: narrowed ? 'Không có bài nào khớp ở mục này.' : TABS.find(([key]) => key === show.tab)[2] }));
      };
      const q = h('input', { class: INPUT, type: 'search', placeholder: 'Tìm theo tiêu đề, thẻ', 'aria-label': 'Tìm bài', value: show.q, oninput: () => { show.q = q.value; draw(); } });
      const pick = h('select', { class: INPUT, 'aria-label': 'Lọc theo chuyên mục', onchange: () => { show.cat = pick.value; draw(); } }, h('option', { value: '', text: 'Mọi chuyên mục' }), Object.entries(cats).map(([k, c]) => h('option', { value: k, text: c.name })));
      pick.value = show.cat;
      draw();
      return [tabs, h('div', { class: 'grid sm:grid-cols-2 gap-3' }, q, pick), groups];
    });
  }

  function topics() {
    return fromList((r) => {
      const input = h('input', { class: INPUT, type: 'text', maxlength: 200, 'aria-label': 'Chủ đề mới', placeholder: 'Ví dụ: cách sao lưu ảnh điện thoại' });
      const add = async (e) => {
        e.preventDefault();
        const a = await call('/chu-de', 'POST', { text: input.value });
        if (a.error) return toast(a.error);
        refresh();
      };
      return [card(null,
        h('form', { class: 'flex flex-wrap items-center gap-2', onsubmit: add }, h('div', { class: 'flex-1 min-w-0' }, input), h('button', { type: 'submit', class: MAIN, text: 'Thêm' })),
        r.topics.length ? h('ul', { class: 'adm-arts' }, r.topics.map((t) => h('li', { class: 'adm-art' }, h('span', { class: 'adm-art-text text-sm', text: t.text }),
          btn('Xóa', async () => { const a = await call('/chu-de/' + t.id, 'DELETE'); if (a.error) return toast(a.error); refresh(); }, { 'aria-label': `Xóa chủ đề ${t.text}` })))) : h('p', { class: 'adm-empty', text: 'Chưa có chủ đề nào. Trợ lý tự chọn tin để viết.' }))];
    }, (r) => r.topics);
  }

  // the first screen: what waits for the owner, then how the news is doing
  function overview(more) {
    return fromList((r) => {
      const n = tallies(r.items), to = (tab) => () => { show.tab = tab; show.q = show.cat = ''; go('bai-viet'); };
      const waits = r.items.filter((x) => ['draft', 'planned'].includes(stateOf(x)));
      const read = r.items.filter((x) => stateOf(x) === 'published' && x.views).sort((a, b) => b.views - a.views).slice(0, 5);
      const num = (text, value, tab, cls = '') => h('button', { type: 'button', class: `adm-num ${cls}`, onclick: to(tab) }, h('span', { text }), h('b', { text: value }));
      return [
        h('div', { class: 'adm-nums' }, num('Chờ duyệt', n.draft, 'draft', n.draft ? 'is-wait' : ''), num('Hẹn giờ', n.planned, 'planned'), num('AI đăng hôm nay', `${n.today}/${r.aDay}`, 'published'), num('Trên web', n.published, 'published'), num('Lượt đọc', number(n.views), 'published')),
        card('Cần bạn xem', waits.length ? h('ul', { class: 'adm-arts' }, waits.slice(0, 6).map(row)) : h('p', { class: 'adm-empty', text: 'Không có bài nào chờ duyệt hay hẹn giờ.' })),
        h('div', { class: 'adm-two' },
          card('Đọc nhiều nhất', read.length ? h('ol', { class: 'adm-top5' }, read.map((x) => h('li', {}, h('button', { type: 'button', onclick: () => edit(x.id) }, h('span', { text: x.title }), h('b', { text: number(x.views) }))))) : h('p', { class: 'adm-empty', text: 'Chưa có lượt đọc nào.' })),
          more),
      ];
    });
  }

  let drawTimer = 0;
  // what is typed, drawn by the Worker as the page would be; the newest answer wins
  function redraw(wait = 700) {
    clearTimeout(drawTimer);
    if (!cur || !previewOn?.()) return;
    drawTimer = setTimeout(async () => {
      const f = cur?.form, asked = f && JSON.stringify(f);
      if (!f) return;
      const r = await call('/xem', 'POST', { ...f, tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), sources: readSources(f.sources), ai: cur.ai });
      if (!r.error && cur && JSON.stringify(cur.form) === asked) preview(r.html);
    }, wait);
  }

  function editor() {
    const f = cur.form, say = h('p', { class: 'text-sm', role: 'status' });
    const problem = (text) => { say.className = 'text-sm font-semibold text-rose-700'; say.textContent = text; };
    const boxes = [];
    const field = (name, label, el, { hint, count, above } = {}) => {
      const tell = count && h('span', { class: 'adm-count' }), shown = () => { if (count) tell.textContent = count(el.value); };
      boxes.push(el); el.value = f[name]; el.addEventListener('input', () => { f[name] = el.value; shown(); redraw(); }); shown();
      return h('div', { class: 'adm-field' }, h('label', { for: 'bai-' + name }, label), tell, above, el, hint ? h('span', { class: 'adm-note', text: hint }) : null);
    };
    const area = (rows, name) => h('textarea', { class: INPUT, rows, id: 'bai-' + name });
    const line = (name) => h('input', { class: INPUT, type: 'text', id: 'bai-' + name });
    const of = (max) => (v) => `${Array.from(v).length}/${max}`;
    const length = (v) => { const n = v.split(/\s+/).filter(Boolean).length; return `${number(n)} từ · đọc ${Math.max(1, Math.round(n / 200))} phút`; };
    let busy = false;
    // one request at a time: a second press while the first is on its way would be refused as an old copy, and words typed meanwhile would be lost
    const once = (fn) => async () => { if (busy) return; busy = true; boxes.forEach((el) => { el.disabled = true; }); try { await fn(); } finally { busy = false; boxes.forEach((el) => { el.disabled = false; }); } };
    async function save() {
      if (cur.id && !dirty()) return true;
      const r = await call(cur.id ? '/' + cur.id : '', cur.id ? 'PUT' : 'POST', { ...f, tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), sources: readSources(f.sources), updated_at: cur.updated_at });
      if (r.error) { problem(r.error); return false; }
      open(r); cur.form = Object.assign(f, cur.form); return true; // the boxes on the page go on writing to f
    }
    const text = area(22, 'body');
    // typed for the writer, so Ctrl+Z takes it back
    const put = (r) => {
      text.focus(); text.setSelectionRange(r.from, r.to);
      if (!document.execCommand('insertText', false, r.text)) { text.setRangeText(r.text, r.from, r.to); text.dispatchEvent(new Event('input')); }
      text.setSelectionRange(r.start, r.end);
    };
    const tool = (label, icon, kind) => h('button', { type: 'button', class: 'adm-ib', title: label, 'aria-label': label, onclick: () => put(mark(text.value, text.selectionStart, text.selectionEnd, kind)) }, icon);
    // the picture goes on a line of its own, with the cursor where its words belong
    const picture = () => pickPicture((href) => {
      const at = text.selectionStart, before = text.value.slice(0, at).replace(/\n*$/, ''), head = `${before ? before + '\n\n' : ''}![`;
      f.body = text.value = `${head}](${href})\n\n${text.value.slice(at).replace(/^\n*/, '')}`;
      text.focus(); text.setSelectionRange(head.length, head.length); redraw();
      toast('Gõ mô tả ảnh vào giữa hai dấu [ ].');
    });
    const tools = h('div', { class: 'adm-tools', role: 'group', 'aria-label': 'Định dạng nội dung' },
      tool('In đậm', ic('bold'), 'bold'), tool('Tiêu đề mục', ic('heading-2'), 'h2'), tool('Gạch đầu dòng', ic('list'), 'ul'), tool('Đánh số', ic('list-ordered'), 'ol'), tool('Trích dẫn', ic('quote'), 'quote'), tool('Chèn link', ic('link'), 'link'),
      h('button', { type: 'button', class: 'adm-ib', title: 'Chèn ảnh', 'aria-label': 'Chèn ảnh', onclick: picture }, ic('image-plus')));
    const when = h('input', { class: INPUT, type: 'datetime-local', 'aria-label': 'Giờ hẹn đăng' }), why = h('input', { class: INPUT, type: 'text', maxlength: 300, 'aria-label': 'Lý do bỏ bài', placeholder: 'Lý do bỏ (không bắt buộc), trợ lý sẽ đọc' });
    async function setStatus(status, done, more = {}) {
      if (status === 'published' ? !(await save()) : dirty() && !confirm('Bỏ phần chưa lưu của bài này?')) return;
      const r = await call(`/${cur.id}/status`, 'PUT', { status, ...more });
      if (r.error) return problem(r.error);
      toast(done); close();
    }
    const live = cur.status === 'published', planned = cur.status === 'planned';
    const plan = async () => {
      const t = new Date(when.value);
      if (!(t > new Date())) return problem('Chọn ngày giờ ở phía trước.');
      await setStatus('published', `Đã hẹn đăng lúc ${day(t)}.`, { at: t.toISOString() });
    };
    redraw(0);
    return [
      h('div', { class: 'adm-state' }, h('button', { type: 'button', class: 'adm-btn', onclick: () => { if (!dirty() || confirm('Bỏ phần chưa lưu của bài này?')) close(); } }, ic('chevron-left'), 'Về danh sách'),
        h('p', { class: 'adm-note', text: `${live ? `Đang trên web · ${cur.views} lượt đọc` : planned ? `Hẹn đăng lúc ${day(cur.at)}` : cur.status === 'draft' ? 'Bản nháp' : `Đã gỡ${cur.reason ? `: ${cur.reason}` : ''}`}${cur.ai ? ' · AI soạn: đọc kỹ và mở thử link nguồn trước khi đăng' : ''}` })),
      card(null,
        field('title', 'Tiêu đề', line('title'), { count: of(150) }),
        field('summary', 'Tóm tắt (hiện trên thẻ tin)', area(3, 'summary'), { count: of(300) }),
        field('body', 'Nội dung', text, { above: tools, count: length, hint: 'Cách một dòng trống để sang đoạn mới.' })),
      card(null,
        h('div', { class: 'adm-two' },
          field('category', 'Chuyên mục', h('select', { class: INPUT, id: 'bai-category' }, Object.entries(cats).map(([k, c]) => h('option', { value: k, text: c.name })))),
          field('tags', 'Thẻ, cách nhau bằng dấu phẩy', line('tags'))),
        field('sources', 'Nguồn, mỗi dòng một nguồn, tối đa 3', area(3, 'sources'), { hint: 'Tên nguồn | https://…', count: (v) => `${readSources(v).length}/3` })),
      live && !planned ? null : card(null, h('div', { class: 'flex flex-wrap items-center gap-2' }, h('div', { class: 'w-full sm:w-auto' }, when), btn(planned ? 'Đổi giờ hẹn' : 'Hẹn giờ đăng', once(plan)), h('span', { class: 'adm-note', text: 'theo giờ trên máy bạn' })),
        cur.id && cur.status === 'draft' ? why : null),
      h('div', { class: 'adm-bar' }, h('div', { class: 'adm-bar-in' }, h('div', { class: 'flex-1 min-w-0' }, say),
        planned ? btn('Thôi hẹn giờ', once(() => setStatus('draft', 'Đã đưa bài về bản nháp.'))) : cur.id && cur.status !== 'removed' ? btn(live ? 'Gỡ khỏi web' : 'Bỏ bài này', once(() => setStatus('removed', live ? 'Đã gỡ bài khỏi web.' : 'Đã bỏ bản nháp.', { reason: live ? '' : why.value }))) : null,
        btn('Mở bản xem trước', once(async () => {
          const tab = window.open('', '_blank'); // opened by the press itself, else the browser blocks it
          if (await save()) { if (tab) tab.location = '/admin/xem-truoc/tin/' + cur.slug; refresh(); } else tab?.close();
        })),
        h('button', { type: 'button', class: live ? MAIN : 'adm-btn', text: 'Lưu', onclick: once(async () => { if (await save()) { toast('Đã lưu bài.'); refresh(); } }) }),
        live ? null : h('button', { type: 'button', class: MAIN, text: planned ? 'Đăng ngay' : 'Đăng lên web', onclick: once(() => setStatus('published', 'Đã đăng lên web.')) }))),
    ];
  }

  return { panel: () => (cur ? editor() : list()), topics, overview, writeBtn, redraw, editing: () => !!cur, dirty, leave: () => { cur = null; clearTimeout(drawTimer); } };
}
