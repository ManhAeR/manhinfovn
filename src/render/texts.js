// The words of the software pages (/update-qlvb/, /nhac-het-gio/, /tools/ho-tro-tai/) and of the head of /tin/: pages.<key>.text in the content.
// The markup stays in the html files. A single text has its own region there, <!--c:<group>.<name>-->; a list is one region, drawn here.
import { esc, rich, own } from './util.js';
import { icon } from './icon.js';
import { ACCENTS } from './blocks.js';

const t = (name, label) => ({ name, kind: 'text', ...(label ? { label } : {}) });
const r = (name, label) => ({ ...t(name, label), kind: 'rich' });
const lines = (name, label) => ({ name, kind: 'list', label, fields: [{ name: '', kind: 'rich' }] });
const items = (fields, label = 'Các mục') => ({ name: 'items', kind: 'list', label, fields });
const group = (name, label, fields) => ({ name, kind: 'group', label, fields });
const pic = [{ name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' }];

const shown = (v) => (Array.isArray(v) ? v : []).filter((x) => x && !x.hidden);
const DARK = 'text-slate-900 dark:text-white';
const body = (s) => rich(s, { tag: 'b' });
const strong = (s) => rich(s, { tag: 'b', strong: DARK });
const chip = (x, colours) => `<div class="w-11 h-11 shrink-0 rounded-2xl ${colours} flex items-center justify-center">${icon(x.icon, 'w-5 h-5')}</div>`;
const badge = (x) => (own(ACCENTS, x.accent) || ACCENTS.indigo).badge;
const bullets = (v) => `
            <ul class="mt-2 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">${shown(v).map((s) => `
              <li>${body(s)}</li>`).join('')}
            </ul>`;
const card = (x, colours) => `
        <article class="bento-card rounded-3xl p-6">
          <div class="relative z-10">
            ${chip(x, colours)}
            <h3 class="mt-4 font-display font-bold text-lg text-slate-900 dark:text-white">${esc(x.title)}</h3>${bullets(x.lines)}
          </div>
        </article>`;
const steps = (v) => shown(v).map((s, i) => `
            <li class="p-4 rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.04]"><b class="${DARK}">${i + 1}.</b> ${body(s)}</li>`).join('');
// the colours of YouTube, TikTok and Facebook, in the order of the list
const BRANDS = ['bg-red-500/10 text-red-600 dark:text-red-400', 'bg-slate-900/10 dark:bg-white/10 text-slate-900 dark:text-white', 'bg-blue-500/10 text-blue-600 dark:text-blue-400'];

// one version in the history; js/lich-su-ban.js fills a copy of the empty one for a version that is only on GitHub
const version = (x, open) => `
            <div class="faq-item rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 overflow-hidden" data-version="${esc(x.version)}">
              <button type="button" data-action="faq" aria-expanded="${open}" class="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 font-display font-bold text-sm text-slate-900 dark:text-white">
                <span>Phiên bản ${esc(x.version)}${x.date ? ` (${esc(x.date)})` : ''}</span>
                <i data-lucide="chevron-down" class="faq-icon w-4 h-4 text-indigo-500 shrink-0 transition-transform duration-300${open ? ' rotate-180' : ''}"></i>
              </button>
              <div class="faq-content${open ? '' : ' hidden'} px-4 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed"><ul class="list-disc pl-5 space-y-1.5">${shown(x.lines).map((s) => `<li>${body(s)}</li>`).join('')}</ul></div>
            </div>`;

// parts the pages of the Windows programs share
const part = {
  points: group('points', 'Ba điểm chính', [items([...pic, t('title'), r('desc')])]),
  features: group('features', 'Làm được gì', [t('title'), items([...pic, t('title'), lines('lines', 'Các dòng')])]),
  install: group('install', 'Cài lần đầu', [t('title'), lines('steps', 'Các bước'), r('note')]),
  history: group('history', 'Lịch sử cập nhật', [t('title'), t('button', 'Nhãn nút ở đầu trang'), { ...items([t('version', 'Phiên bản (ví dụ 1.0.6)'), t('date', 'Ngày (ví dụ 24/12/2026)'), lines('lines', 'Các thay đổi')], 'Các phiên bản'), hint: 'Web hiện 5 bản mới nhất. Bản mới chỉ có trên GitHub thì web tự thêm; bản có ở đây thì web dùng chữ ở đây. Không muốn hiện một bản thì bấm Ẩn, vì xóa thì web lấy lại từ GitHub.' }]),
  faq: group('faq', 'Câu hỏi thường gặp', [t('title'), items([t('q'), r('a'), { name: 'open', kind: 'bool' }])]),
  needs: group('needs', 'Yêu cầu máy', [t('title'), lines('lines', 'Các dòng')]),
  help: group('help', 'Cần hỗ trợ', [t('title'), r('desc'), t('button', 'Nhãn nút')]),
};

const terms = (v) => shown(v).map((x) => `
          <div>
            <dt class="font-display font-bold text-slate-900 dark:text-white">${esc(x.title)}</dt>
            <dd class="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${body(x.desc)}</dd>
          </div>`).join('');
const LISTS = {
  'points.items': (v) => shown(v).map((x) => `
      <div class="bento-card rounded-3xl p-6">
        <div class="relative z-10 flex items-start gap-4">
          ${chip(x, badge(x))}
          <div>
            <h2 class="font-display font-bold text-base text-slate-900 dark:text-white">${esc(x.title)}</h2>
            <p class="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${body(x.desc)}</p>
          </div>
        </div>
      </div>`).join(''),
  'features.items': (v) => shown(v).map((x) => card(x, badge(x))).join(''),
  'roles.items': terms,
  'times.items': terms,
  'install.steps': steps,
  'update.steps': steps,
  'daily.steps': steps,
  // a hidden version is still named, so the script does not bring it back from GitHub
  'history.items': (v) => shown(v).sort((a, b) => String(b.version).localeCompare(String(a.version), 'en', { numeric: true })).slice(0, 5).map((x, i) => version(x, !i)).join('')
      + (Array.isArray(v) ? v : []).filter((x) => x?.hidden).map((x) => `
            <div hidden data-version="${esc(x.version)}"></div>`).join('') + `
            <template id="version-history-row">${version({ version: '' }, false)}
            </template>`,
  'faq.items': (v) => shown(v).map((x) => `
            <div class="faq-item rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 overflow-hidden">
              <button type="button" data-action="faq" aria-expanded="${x.open === true}" class="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 font-display font-bold text-sm text-slate-900 dark:text-white">
                <span>${esc(x.q)}</span>
                <i data-lucide="chevron-down" class="faq-icon w-4 h-4 text-indigo-500 shrink-0 transition-transform duration-300${x.open === true ? ' rotate-180' : ''}"></i>
              </button>
              <div class="faq-content${x.open === true ? '' : ' hidden'} px-4 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed break-words">${body(x.a)}</div>
            </div>`).join(''),
  'needs.lines': (v) => shown(v).map((s) => `
              <li>${strong(s)}</li>`).join(''),
};

export const PAGE_TEXTS = {
  'update-qlvb': {
    fields: [
      group('hero', 'Đầu trang', [t('badge'), t('title'), r('desc'), t('download', 'Nút tải (khi chưa hỏi được GitHub)'), t('trust', 'Nút tải bộ cài đặt tin cậy'), t('usb', 'Nút Cập nhật bằng tệp'), t('release', 'Dòng dưới nút (khi chưa hỏi được GitHub)')]),
      part.points,
      part.features,
      group('roles', 'Vai trò', [t('title'), items([t('title', 'Tên vai trò'), r('desc')])]),
      part.install,
      group('update', 'Cập nhật không có Internet', [t('title'), lines('steps', 'Các bước'), r('note')]),
      part.history,
      part.faq,
      part.needs,
      part.help,
    ],
    lists: LISTS,
  },
  'nhac-het-gio': {
    fields: [
      group('hero', 'Đầu trang', [t('badge'), t('title'), r('desc'), t('download', 'Nút tải (khi chưa hỏi được GitHub)'), t('release', 'Dòng dưới nút (khi chưa hỏi được GitHub)')]),
      part.points,
      part.features,
      group('times', 'Các lần nhắc', [t('title'), items([t('title', 'Lần nhắc'), r('desc')])]),
      part.install,
      group('daily', 'Dùng hằng ngày', [t('title'), lines('steps', 'Các việc'), r('note')]),
      part.history,
      part.faq,
      part.needs,
      part.help,
    ],
    lists: LISTS,
  },
  tin: { fields: [group('hero', 'Đầu trang (cũng là đầu trang chủ)', [t('title'), t('desc')])], lists: {} },
  video: {
    fields: [
      group('hero', 'Đầu trang', [t('badge'), t('title'), r('desc'), t('download', 'Nút Tải phần mềm'), t('how', 'Nút Cách dùng')]),
      group('platforms', 'Tải được gì', [t('title'), items([{ name: 'icon', kind: 'icon' }, t('title'), lines('lines', 'Các dòng')])]),
      group('how', 'Cách dùng', [t('title'), lines('steps', 'Các bước')]),
      group('install', 'Cài đặt', [t('title'), lines('steps', 'Các bước'), r('note'), t('contact', 'Nút tải (khi chưa hỏi được GitHub)'), t('source', 'Nút mã nguồn')]),
      group('why', 'Vì sao là phần mềm', [t('title'), lines('paragraphs', 'Các đoạn')]),
    ],
    lists: {
      'platforms.items': (v) => shown(v).map((x, i) => card(x, BRANDS[i % BRANDS.length])).join(''),
      'how.steps': steps,
      'install.steps': (v) => shown(v).map((s) => `
            <li>${body(s)}</li>`).join(''),
      'why.paragraphs': (v) => shown(v).map((s) => `
          <p class="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${strong(s)}</p>`).join(''),
    },
  },
};

// region name → its HTML, for the page's texts; no texts on the other pages
export function textRegions(page, text) {
  const spec = own(PAGE_TEXTS, page), out = {};
  for (const g of spec ? spec.fields : []) for (const f of g.fields) {
    const name = `${g.name}.${f.name}`, value = () => text?.[g.name]?.[f.name];
    out[name] = f.kind === 'list' ? () => spec.lists[name](value()) : f.kind === 'rich' ? () => body(value()) : () => esc(value());
  }
  return out;
}
