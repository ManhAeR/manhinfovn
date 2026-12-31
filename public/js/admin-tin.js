// Phần "Bài viết" của trang quản trị: danh sách, sửa, xem trước, đăng, gỡ bài (API /api/admin/tin, src/news/api.js).
// Bài lưu riêng, không nằm trong nội dung site, nên có nút Lưu riêng. Chữ của bài chỉ gán bằng .value / textContent.
import { fold } from './admin-lib.js';

const API = '/api/admin/tin';
const FIELDS = ['title', 'summary', 'body', 'category', 'tags', 'sources'];
const GROUPS = [['draft', 'Bản nháp chờ duyệt'], ['planned', 'Hẹn giờ đăng'], ['published', 'Đang trên web'], ['removed', 'Đã gỡ hoặc bỏ']];

// a planned article is "published" with its time still to come
export const stateOf = (x, now = Date.now()) => (x.status === 'published' && Date.parse(x.published_at) > now ? 'planned' : x.status);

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

export function newsSection({ h, btn, card, INPUT, toast, refresh, pickPicture }) {
  const show = { q: '', cat: '' }; // what the list is narrowed to
  let cur = null, base = '', cats = {}; // cur: the form as typed; base: the same when it was last saved
  const form = (a) => ({ title: a.title, summary: a.summary, body: a.body, category: a.category, tags: a.tags.join(', '), sources: sourceLines(a.sources) });
  const typed = () => JSON.stringify(FIELDS.map((k) => cur.form[k]));
  const dirty = () => !!cur && typed() !== base;
  const open = (a) => { cur = { id: a.id, slug: a.slug, status: stateOf(a), at: a.published_at, pinned: a.pinned, views: a.views, reason: a.reason, ai: a.ai, updated_at: a.updated_at, form: form(a) }; base = typed(); };
  const close = () => { cur = null; refresh(); };

  // the answer, or { error }: a lost login answers with a page, not JSON
  async function call(path, method = 'GET', body) {
    try {
      const res = await fetch(API + path, { method, headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), cache: 'no-store' });
      const data = await res.json();
      return res.ok ? data : { error: data.error || `Lỗi ${res.status}.`, problems: data.problems };
    } catch { return { error: 'Không kết nối được (mất mạng hoặc phiên đăng nhập đã hết hạn).' }; }
  }

  const day = (iso) => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  function topicsCard(topics) {
    const input = h('input', { class: INPUT, type: 'text', maxlength: 200, 'aria-label': 'Chủ đề mới', placeholder: 'Ví dụ: cách sao lưu ảnh điện thoại' });
    const add = async (e) => {
      e.preventDefault();
      const r = await call('/chu-de', 'POST', { text: input.value });
      if (r.error) return toast(r.error);
      refresh();
    };
    return card(`Chủ đề gợi ý cho trợ lý (${topics.length})`,
      h('p', { class: 'text-xs text-slate-500', text: 'Trợ lý ưu tiên viết các chủ đề này. Có bài rồi thì xóa chủ đề đi.' }),
      topics.length ? h('ul', { class: 'space-y-2' }, topics.map((t) => h('li', { class: 'flex flex-wrap items-center gap-3' }, h('span', { class: 'flex-1 min-w-0 text-sm', text: t.text }),
        btn('Xóa', async () => { const r = await call('/chu-de/' + t.id, 'DELETE'); if (r.error) return toast(r.error); refresh(); }, { 'aria-label': `Xóa chủ đề ${t.text}` })))) : null,
      h('form', { class: 'flex flex-wrap items-center gap-2', onsubmit: add }, h('div', { class: 'flex-1 min-w-0' }, input), h('button', { type: 'submit', class: 'px-4 py-2 rounded-xl text-sm font-bold bg-indigo-600 text-white hover:bg-indigo-700', text: 'Thêm' })));
  }

  function list() {
    const box = h('div', { class: 'space-y-4' }, h('p', { class: 'text-sm text-slate-600', text: 'Đang tải danh sách bài…' }));
    call('').then((r) => {
      if (r.error) return box.replaceChildren(h('p', { class: 'text-sm text-rose-700', role: 'alert', text: r.error }), btn('Thử lại', refresh));
      cats = r.categories;
      const pin = (x) => btn(x.pinned ? 'Bỏ ghim' : 'Ghim', async () => { const a = await call(`/${x.id}/pin`, 'PUT', { on: !x.pinned }); toast(a.error || (x.pinned ? 'Đã bỏ ghim.' : 'Đã ghim lên đầu trang chủ.')); refresh(); });
      const row = (x) => {
        const state = stateOf(x), when = x.published_at ? `${state === 'planned' ? 'hẹn' : 'đăng'} ${day(x.published_at)}` : `tạo ${day(x.created_at)}`;
        return h('li', { class: 'rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-3' },
          h('div', { class: 'flex-1 min-w-0 space-y-1' }, h('p', { class: 'text-sm font-bold', text: x.title }),
            h('p', { class: 'text-xs text-slate-600', text: [cats[x.category]?.name || x.category, x.ai ? 'AI soạn' : 'Tự viết', when, x.published_at && state !== 'planned' ? `${x.views.toLocaleString('vi-VN')} lượt đọc` : '', x.pinned ? 'đang ghim' : ''].filter(Boolean).join(' · ') }),
            x.reason ? h('p', { class: 'text-xs text-slate-600', text: `Lý do bỏ: ${x.reason}` }) : null),
          state === 'published' ? pin(x) : null,
          btn(x.status === 'draft' ? 'Đọc và duyệt' : 'Mở', async () => { const a = await call('/' + x.id); if (a.error) return toast(a.error); open(a); refresh(); }));
      };
      const groups = h('div', { class: 'space-y-4' });
      const draw = () => {
        const words = fold(show.q).split(/\s+/).filter(Boolean);
        const hits = r.items.filter((x) => (!show.cat || x.category === show.cat) && words.every((w) => fold([x.title, ...x.tags].join(' ')).includes(w)));
        groups.replaceChildren(...GROUPS.map(([state, name]) => {
          const items = hits.filter((x) => stateOf(x) === state);
          return items.length || state === 'draft' ? card(`${name} (${items.length})`, items.length ? h('ul', { class: 'space-y-2' }, items.map(row)) : h('p', { class: 'text-sm text-slate-600', text: 'Không có bản nháp nào.' })) : null;
        }).filter(Boolean));
      };
      const q = h('input', { class: INPUT, type: 'search', placeholder: 'Tìm theo tiêu đề, thẻ', 'aria-label': 'Tìm bài', value: show.q, oninput: () => { show.q = q.value; draw(); } });
      const pick = h('select', { class: INPUT, 'aria-label': 'Lọc theo chuyên mục', onchange: () => { show.cat = pick.value; draw(); } }, h('option', { value: '', text: 'Mọi chuyên mục' }), Object.entries(cats).map(([k, c]) => h('option', { value: k, text: c.name })));
      pick.value = show.cat;
      draw();
      box.replaceChildren(h('div', { class: 'grid sm:grid-cols-2 gap-3' }, q, pick), groups, topicsCard(r.topics));
    });
    const write = async () => {
      if (!Object.keys(cats).length) return toast('Đợi danh sách tải xong rồi bấm lại.');
      open({ title: '', summary: '', body: '', category: Object.keys(cats)[0], tags: [], sources: [], status: 'draft', ai: 0 }); refresh();
    };
    return [card('Bài viết', h('p', { class: 'text-xs text-slate-500', text: 'Bài lên web khi bạn bấm "Đăng lên web", hẹn giờ, hoặc bấm Duyệt trên Telegram. Bài đã gỡ vẫn giữ ở đây, đăng lại được.' }), h('div', {}, btn('Viết bài mới', write))), box];
  }

  function editor() {
    const f = cur.form, say = h('p', { class: 'text-sm', role: 'status' });
    const problem = (text) => { say.className = 'text-sm font-semibold text-rose-700'; say.textContent = text; };
    const boxes = [];
    const field = (name, label, el, hint) => { boxes.push(el); el.value = f[name]; el.addEventListener('input', () => { f[name] = el.value; }); return h('label', { class: 'block space-y-1' }, h('span', { class: 'text-xs font-bold text-slate-600', text: label }), el, hint ? h('span', { class: 'block text-xs text-slate-500', text: hint }) : null); };
    const area = (rows) => h('textarea', { class: INPUT, rows });
    let busy = false;
    // one request at a time: a second press while the first is on its way would be refused as an old copy, and words typed meanwhile would be lost
    const once = (fn) => async () => { if (busy) return; busy = true; boxes.forEach((el) => { el.disabled = true; }); try { await fn(); } finally { busy = false; boxes.forEach((el) => { el.disabled = false; }); } };
    async function save() {
      if (cur.id && !dirty()) return true;
      const r = await call(cur.id ? '/' + cur.id : '', cur.id ? 'PUT' : 'POST', { ...f, tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), sources: readSources(f.sources), updated_at: cur.updated_at });
      if (r.error) { problem(r.error); return false; }
      open(r); cur.form = Object.assign(f, cur.form); return true; // the boxes on the page go on writing to f
    }
    const text = area(22);
    // the picture goes on a line of its own, with the cursor where its words belong
    const picture = () => pickPicture((href) => {
      const at = text.selectionStart, before = text.value.slice(0, at).replace(/\n*$/, ''), mark = `${before ? before + '\n\n' : ''}![`;
      f.body = text.value = `${mark}](${href})\n\n${text.value.slice(at).replace(/^\n*/, '')}`;
      text.focus(); text.setSelectionRange(mark.length, mark.length);
      toast('Gõ mô tả ảnh vào giữa hai dấu [ ].');
    });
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
    return card(cur.id ? 'Sửa bài' : 'Bài mới',
      h('p', { class: 'text-xs text-slate-600', text: `${live ? `Đang trên web · ${cur.views} lượt đọc` : planned ? `Hẹn đăng lúc ${day(cur.at)}` : cur.status === 'draft' ? 'Bản nháp' : `Đã gỡ${cur.reason ? `: ${cur.reason}` : ''}`}${cur.ai ? ' · AI soạn: đọc kỹ và mở thử link nguồn trước khi đăng' : ''}` }),
      field('title', 'Tiêu đề', h('input', { class: INPUT, type: 'text' })),
      field('summary', 'Tóm tắt (hiện trên thẻ tin)', area(3)),
      field('category', 'Chuyên mục', h('select', { class: INPUT }, Object.entries(cats).map(([k, c]) => h('option', { value: k, text: c.name })))),
      field('body', 'Nội dung', text, 'Cách một dòng trống để sang đoạn mới. ## Tiêu đề mục · - gạch đầu dòng · 1. đánh số · > trích dẫn · **in đậm** · [chữ](https://…)'),
      h('div', {}, btn('Chèn ảnh', picture)),
      field('tags', 'Thẻ, cách nhau bằng dấu phẩy', h('input', { class: INPUT, type: 'text' })),
      field('sources', 'Nguồn, mỗi dòng một nguồn', area(4), 'Tên nguồn | https://…'),
      live ? null : h('div', { class: 'flex flex-wrap items-center gap-2' }, h('div', { class: 'w-full sm:w-auto' }, when), btn(planned ? 'Đổi giờ hẹn' : 'Hẹn giờ đăng', once(plan)), h('span', { class: 'text-xs text-slate-500', text: 'theo giờ trên máy bạn' })),
      cur.id && cur.status === 'draft' ? why : null,
      say,
      h('div', { class: 'flex flex-wrap gap-2' },
        btn('Về danh sách', () => { if (!dirty() || confirm('Bỏ phần chưa lưu của bài này?')) close(); }),
        btn('Lưu', once(async () => { if (await save()) { toast('Đã lưu bài.'); refresh(); } })),
        btn('Xem trước', once(async () => {
          const tab = window.open('', '_blank'); // opened by the press itself, else the browser blocks it
          if (await save()) { if (tab) tab.location = '/admin/xem-truoc/tin/' + cur.slug; refresh(); } else tab?.close();
        })),
        planned ? btn('Thôi hẹn giờ', once(() => setStatus('draft', 'Đã đưa bài về bản nháp.'))) : cur.id && cur.status !== 'removed' ? btn(live ? 'Gỡ khỏi web' : 'Bỏ bài này', once(() => setStatus('removed', live ? 'Đã gỡ bài khỏi web.' : 'Đã bỏ bản nháp.', { reason: live ? '' : why.value }))) : null,
        live ? null : h('button', { type: 'button', class: 'px-4 py-2 rounded-xl text-sm font-bold bg-indigo-600 text-white hover:bg-indigo-700', text: planned ? 'Đăng ngay' : 'Đăng lên web', onclick: once(() => setStatus('published', 'Đã đăng lên web.')) })));
  }

  return { panel: () => (cur ? editor() : list()), dirty, leave: () => { cur = null; } };
}
