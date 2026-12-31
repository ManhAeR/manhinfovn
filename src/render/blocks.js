// Blocks of the 7 section pages. A page is { grid: { bp }, blocks: [...] }; a block is { id, type, width, hidden, ...fields }.
// BLOCK_TYPES[type].fields lists the editable fields (the admin page builds its forms from it), render() gives the HTML.
// Field kinds: text, rich (**bold**), number, bool, choice (one of options), icon, accent, href, illustration; list (array of items with fields,
// or of plain texts when the one field has no name), group (one object with fields), blocks (inner blocks of a stack).
// Every list item may also have hidden: true.
// The markup is the one the pages had (same classes), so css/tailwind.css needs no rebuild for the default content.
import { esc, rich, cls, own, safeHref } from './util.js';
import { icon } from './icon.js';
import { PICTURES, ILLUSTRATIONS } from './svgs.js';
import { UPLOAD_IMAGE } from './images.js';
import { siteLink } from './chrome.js';

// written out whole so Tailwind (tailwind.config.js scans src/render/) keeps every class an editor can pick
export const SPAN = {
  md: { 4: 'md:col-span-4', 5: 'md:col-span-5', 6: 'md:col-span-6', 7: 'md:col-span-7', 8: 'md:col-span-8', 12: 'md:col-span-12' },
  lg: { 4: 'lg:col-span-4', 5: 'lg:col-span-5', 6: 'lg:col-span-6', 7: 'lg:col-span-7', 8: 'lg:col-span-8', 12: 'lg:col-span-12' },
};
// solid: behind white text. sky, emerald, amber and orange need the darker shade to reach 4.5:1 (css/style.css)
export const ACCENTS = {
  indigo: { text: 'text-indigo-600 dark:text-indigo-400', chip: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400', badge: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400', tag: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    dot: 'bg-indigo-600 ring-4 ring-indigo-500/20', bar: 'from-indigo-600 to-sky-400', bullet: 'bg-indigo-500', hover: 'hover:border-indigo-500/40', pill: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20',
    title: 'group-hover:text-indigo-600 dark:group-hover:text-indigo-400', icon: 'text-indigo-500', btn: 'hover:bg-indigo-600 dark:hover:bg-indigo-400', link: 'text-indigo-600 dark:text-indigo-400',
    pale: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300', soft: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300', solid: 'bg-indigo-600 hover:bg-indigo-700' },
  sky: { text: 'text-sky-700 dark:text-sky-400', chip: 'bg-sky-500/15 text-sky-700 dark:text-sky-400', badge: 'bg-sky-500/10 text-sky-700 dark:text-sky-400', tag: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
    dot: 'bg-sky-500 ring-4 ring-sky-500/20', bar: 'from-sky-500 to-cyan-400', bullet: 'bg-sky-500', hover: 'hover:border-sky-500/40', pill: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20',
    title: 'group-hover:text-sky-600 dark:group-hover:text-sky-400', icon: 'text-sky-500', btn: 'hover:bg-sky-600 dark:hover:bg-sky-400', link: 'text-sky-700 dark:text-sky-400',
    pale: 'bg-sky-500/10 text-sky-700 dark:text-sky-300', soft: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', solid: 'solid-sky' },
  emerald: { text: 'text-emerald-700 dark:text-emerald-400', chip: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400', badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400', tag: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500 ring-4 ring-emerald-500/20', bar: 'from-emerald-500 to-teal-400', bullet: 'bg-emerald-500', hover: 'hover:border-emerald-500/40', pill: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20',
    title: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400', icon: 'text-emerald-500', btn: 'hover:bg-emerald-600 dark:hover:bg-emerald-400', link: 'text-emerald-700 dark:text-emerald-400',
    pale: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', soft: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', solid: 'solid-emerald' },
  amber: { text: 'text-amber-700 dark:text-amber-400', chip: 'bg-amber-500/15 text-amber-700 dark:text-amber-400', badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-400', tag: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    dot: 'bg-amber-500 ring-4 ring-amber-500/20', bar: 'from-amber-500 to-orange-400', bullet: 'bg-amber-500', hover: 'hover:border-amber-500/40', pill: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20',
    title: 'group-hover:text-amber-600 dark:group-hover:text-amber-400', icon: 'text-amber-500', btn: 'hover:bg-amber-600 dark:hover:bg-amber-400', link: 'text-amber-700 dark:text-amber-400',
    pale: 'bg-amber-500/10 text-amber-700 dark:text-amber-300', soft: 'bg-amber-500/15 text-amber-800 dark:text-amber-300', solid: 'solid-amber' },
  orange: { text: 'text-orange-700 dark:text-orange-400', chip: 'bg-orange-500/15 text-orange-700 dark:text-orange-400', badge: 'bg-orange-500/10 text-orange-700 dark:text-orange-400', tag: 'bg-orange-500/10 text-orange-700 dark:text-orange-300',
    dot: 'bg-orange-500 ring-4 ring-orange-500/20', bar: 'from-orange-500 to-amber-400', bullet: 'bg-orange-500', hover: 'hover:border-orange-500/40', pill: 'bg-orange-500/10 text-orange-700 dark:text-orange-300 border border-orange-500/20',
    title: 'group-hover:text-orange-600 dark:group-hover:text-orange-400', icon: 'text-orange-500', btn: 'hover:bg-orange-600 dark:hover:bg-orange-400', link: 'text-orange-700 dark:text-orange-400',
    pale: 'bg-orange-500/10 text-orange-700 dark:text-orange-300', soft: 'bg-orange-500/15 text-orange-700 dark:text-orange-300', solid: 'solid-orange' },
  rose: { text: 'text-rose-700 dark:text-rose-400', chip: 'bg-rose-500/15 text-rose-700 dark:text-rose-400', badge: 'bg-rose-500/10 text-rose-700 dark:text-rose-400', tag: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500 ring-4 ring-rose-500/20', bar: 'from-rose-500 to-pink-400', bullet: 'bg-rose-500', hover: 'hover:border-rose-500/40', pill: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20',
    title: 'group-hover:text-rose-600 dark:group-hover:text-rose-400', icon: 'text-rose-500', btn: 'hover:bg-rose-600 dark:hover:bg-rose-400', link: 'text-rose-700 dark:text-rose-400',
    pale: 'bg-rose-500/10 text-rose-700 dark:text-rose-300', soft: 'bg-rose-500/15 text-rose-700 dark:text-rose-300', solid: 'bg-rose-600 hover:bg-rose-700' },
  violet: { text: 'text-violet-600 dark:text-violet-400', chip: 'bg-violet-500/15 text-violet-600 dark:text-violet-400', badge: 'bg-violet-500/10 text-violet-600 dark:text-violet-400', tag: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
    dot: 'bg-violet-500 ring-4 ring-violet-500/20', bar: 'from-violet-500 to-fuchsia-400', bullet: 'bg-violet-500', hover: 'hover:border-violet-500/40', pill: 'bg-violet-500/10 text-violet-600 dark:text-violet-300 border border-violet-500/20',
    title: 'group-hover:text-violet-600 dark:group-hover:text-violet-400', icon: 'text-violet-500', btn: 'hover:bg-violet-600 dark:hover:bg-violet-400', link: 'text-violet-600 dark:text-violet-400',
    pale: 'bg-violet-500/10 text-violet-600 dark:text-violet-300', soft: 'bg-violet-500/15 text-violet-700 dark:text-violet-300', solid: 'bg-violet-600 hover:bg-violet-700' },
  fuchsia: { text: 'text-fuchsia-700 dark:text-fuchsia-400', chip: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-400', badge: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-400', tag: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300',
    dot: 'bg-fuchsia-500 ring-4 ring-fuchsia-500/20', bar: 'from-fuchsia-500 to-pink-400', bullet: 'bg-fuchsia-500', hover: 'hover:border-fuchsia-500/40', pill: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-500/20',
    title: 'group-hover:text-fuchsia-600 dark:group-hover:text-fuchsia-400', icon: 'text-fuchsia-500', btn: 'hover:bg-fuchsia-600 dark:hover:bg-fuchsia-400', link: 'text-fuchsia-700 dark:text-fuchsia-400',
    pale: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300', soft: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300', solid: 'bg-fuchsia-600 hover:bg-fuchsia-700' },
};
const accent = (name) => own(ACCENTS, name) || ACCENTS.indigo;
const STRONG = 'font-semibold text-slate-900 dark:text-white';
const href = (ctx, h) => (String(h || '').startsWith('#') ? esc(h) : esc(siteLink(ctx.route, h)));
// the shown items of a list: an item with hidden: true is left out everywhere
const list = (v) => (Array.isArray(v) ? v.filter((x) => !(x && x.hidden === true)) : []);

// pill with an icon above a block's title (page titles, timeline, tool grid)
const badge = (b) => `
            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full ${accent(b.accent).badge} text-xs font-semibold mb-2">
              ${icon(b.icon, 'w-3.5 h-3.5')}
              ${esc(b.eyebrow)}
            </div>`;
const pct = (n) => Math.max(0, Math.min(100, Number(n) || 0));

// small label with an icon above a block's title
const eyebrow = (b, extra) => `
            <div class="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider ${accent(b.accent).text}${extra || ''}">
              ${icon(b.icon, 'w-4 h-4')}
              ${esc(b.eyebrow)}
            </div>`;

export const BLOCK_TYPES = {
  stack: {
    label: 'Cột xếp chồng',
    fields: [{ name: 'blocks', kind: 'blocks' }],
    render: (b, ctx) => `
        <div data-block="${esc(b.id)}" class="${cls(ctx.span, 'flex flex-col gap-5')}">${renderList(list(b.blocks).filter((x) => x && x.type !== 'stack'), { ...ctx, span: '' })}
        </div>`,
  },

  profile: {
    label: 'Thẻ giới thiệu',
    fields: [
      { name: 'status', kind: 'text' }, { name: 'tag', kind: 'text' }, { name: 'avatar', kind: 'image', options: ['avatar'], size: [400, 400] },
      { name: 'badge', kind: 'text' }, { name: 'badgeTitle', kind: 'text' }, { name: 'greeting', kind: 'text' },
      { name: 'name', kind: 'text' }, { name: 'nickname', kind: 'text' }, { name: 'role', kind: 'text' }, { name: 'intro', kind: 'rich' },
      { name: 'buttons', kind: 'list', fields: [{ name: 'label', kind: 'text' }, { name: 'href', kind: 'href' }, { name: 'icon', kind: 'icon' }, { name: 'target', kind: 'choice', options: ['', 'top'] }] },
      { name: 'email', kind: 'text' }, { name: 'copyLabel', kind: 'text' }, { name: 'copyToast', kind: 'text' },
    ],
    render: (b, ctx) => `
        <div data-block="${esc(b.id)}" id="hero-tilt-card" class="${cls('bento-card tilt-card', ctx.span, 'rounded-3xl p-6 sm:p-8 lg:p-10 flex flex-col justify-between')}">
          <div class="relative z-10">
            <div class="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 dark:bg-emerald-400/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                <span class="relative flex h-2.5 w-2.5">
                  <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                ${esc(b.status)}
              </div>
              <span class="text-xs font-medium text-slate-600 dark:text-slate-400 bg-slate-100/90 dark:bg-white/5 px-3 py-1 rounded-full border border-slate-200/70 dark:border-white/10">
                ${esc(b.tag)}
              </span>
            </div>
            <div class="flex flex-col items-start sm:flex-row sm:items-center gap-5 mb-6">
              <div class="relative shrink-0 group/avatar">
                <div class="absolute -inset-1.5 rounded-[28px] bg-gradient-to-tr from-indigo-600 via-sky-400 to-amber-400 opacity-45 blur-md group-hover/avatar:opacity-75 transition-opacity"></div>
                <div class="relative w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 p-0.5 shadow-xl shadow-indigo-500/25">
                  <div class="w-full h-full rounded-[22px] bg-slate-900 flex items-center justify-center overflow-hidden relative">
                    ${UPLOAD_IMAGE.test(b.avatar) ? `<img src="${esc(b.avatar)}" alt="${esc(b.name)}" width="400" height="400" class="w-full h-full object-cover" />` : own(PICTURES, b.avatar) || ''}
                  </div>
                </div>
                <div class="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 shadow-md flex items-center justify-center text-base" title="${esc(b.badgeTitle)}">
                  ${esc(b.badge)}
                </div>
              </div>
              <div>
                <p class="text-sm font-semibold text-indigo-600 dark:text-indigo-400 tracking-wide uppercase mb-2">
                  ${esc(b.greeting)}
                </p>
                <h1 class="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug sm:leading-snug">
                  ${esc(b.name)}
                  <span class="block sm:inline text-gradient-animated">
                    ${esc(b.nickname)}
                  </span>
                </h1>
                <p class="mt-2 text-sm sm:text-base font-medium text-slate-600 dark:text-slate-300">
                  ${esc(b.role)}
                </p>
              </div>
            </div>
            <p class="text-slate-600 dark:text-slate-300/90 text-sm sm:text-base leading-relaxed max-w-2xl">
              ${rich(b.intro, { strong: STRONG })}
            </p>
          </div>
          <div class="relative z-10 mt-8 pt-6 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center gap-3">${list(b.buttons).map((x, i) => i === 0 ? `
            <a href="${href(ctx, x.href)}"${x.target === 'top' ? ' target="_top"' : ''} class="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-lg shadow-indigo-600/25 transition-all hover:-translate-y-0.5">
              <span>${esc(x.label)}</span>
              ${icon(x.icon, 'w-4 h-4')}
            </a>` : `
            <a href="${href(ctx, x.href)}"${x.target === 'top' ? ' target="_top"' : ''} class="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/70 hover:bg-white dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-white/15 font-semibold text-sm transition-all hover:-translate-y-0.5">
              ${icon(x.icon, 'w-4 h-4')}
              <span>${esc(x.label)}</span>
            </a>`).join('')}${b.email ? `
            <button
              type="button"
              data-action="copy" data-arg="${esc(b.email)}" data-toast="${esc(b.copyToast)}"
              class="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 font-medium text-sm transition-all"
            >
              <i data-lucide="copy" class="w-4 h-4 text-indigo-500"></i>
              <span>${esc(b.copyLabel)}</span>
            </button>` : ''}
          </div>
        </div>`,
  },

  contactCard: {
    label: 'Thẻ vị trí và email',
    fields: [
      { name: 'label', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'badge', kind: 'text' },
      { name: 'place', kind: 'text' }, { name: 'placeNote', kind: 'text' }, { name: 'placeIcon', kind: 'icon' },
      { name: 'emailLabel', kind: 'text' }, { name: 'email', kind: 'text' }, { name: 'copyLabel', kind: 'text' }, { name: 'copyToast', kind: 'text' },
    ],
    render: (b, ctx) => `
          <div data-block="${esc(b.id)}" class="${cls('bento-card', ctx.span, 'rounded-3xl p-6 flex-1 flex flex-col justify-between')}">
            <div class="relative z-10">
              <div class="flex items-center justify-between mb-4">
                <span class="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  ${icon(b.icon, 'w-3.5 h-3.5 text-rose-500')}
                  ${esc(b.label)}
                </span>
                <span class="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 font-medium">
                  ${esc(b.badge)}
                </span>
              </div>
              <div class="relative rounded-2xl bg-gradient-to-br from-sky-500/10 via-indigo-500/10 to-slate-500/5 border border-slate-200/70 dark:border-white/10 p-4 mb-4 overflow-hidden">
                <div class="flex items-center justify-between">
                  <div>
                    <h2 class="font-display font-bold text-lg text-slate-900 dark:text-white">
                      ${esc(b.place)}
                    </h2>
                    <p class="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      ${esc(b.placeNote)}
                    </p>
                  </div>
                  <div class="w-10 h-10 rounded-2xl bg-white/90 dark:bg-slate-800/90 shadow-sm flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                    ${icon(b.placeIcon, 'w-5 h-5')}
                  </div>
                </div>
              </div>
            </div>
            <div class="relative z-10">
              <p class="text-xs text-slate-500 dark:text-slate-400 mb-2">${esc(b.emailLabel)}</p>
              <button
                type="button"
                data-action="copy" data-arg="${esc(b.email)}" data-toast="${esc(b.copyToast)}"
                class="w-full group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-100/90 dark:bg-slate-950/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200/80 dark:border-white/10 transition-all text-left"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <i data-lucide="mail" class="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0"></i>
                  <span class="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                    ${esc(b.email)}
                  </span>
                </div>
                <span class="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg bg-white dark:bg-white/10 text-indigo-600 dark:text-indigo-300 shadow-sm group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                  <i data-lucide="copy" class="w-3 h-3"></i>
                  ${esc(b.copyLabel)}
                </span>
              </button>
            </div>
          </div>`,
  },

  metrics: {
    label: 'Ô số liệu',
    // layout "cards": one card per number with icon and note (Năng lực); otherwise two small boxes in one card (Giới thiệu)
    fields: [{ name: 'layout', kind: 'choice', options: ['', 'cards'] }, { name: 'items', kind: 'list', fields: [{ name: 'icon', kind: 'icon' }, { name: 'value', kind: 'text' }, { name: 'label', kind: 'text' }, { name: 'desc', kind: 'text' }, { name: 'accent', kind: 'accent' }] }],
    render: (b, ctx) => b.layout === 'cards' ? `
      <div data-block="${esc(b.id)}" class="${cls(ctx.span, 'grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5')}">${list(b.items).map((x) => `
        <div class="bento-card rounded-3xl p-5 sm:p-6">
          <div class="relative z-10">
            <div class="w-10 h-10 rounded-2xl ${accent(x.accent).chip} flex items-center justify-center mb-3">
              ${icon(x.icon, 'w-5 h-5')}
            </div>
            <div class="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">${esc(x.value)}</div>
            <div class="text-xs sm:text-sm font-semibold ${accent(x.accent).text} mt-1">${esc(x.label)}</div>
            <p class="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1">${esc(x.desc)}</p>
          </div>
        </div>`).join('')}
      </div>` : `
          <div data-block="${esc(b.id)}" class="${cls('bento-card', ctx.span, 'rounded-3xl p-6')}">
            <div class="relative z-10 grid grid-cols-2 gap-3">${list(b.items).map((x) => `
              <div class="rounded-2xl bg-slate-100/80 dark:bg-white/5 p-3.5 border border-slate-200/60 dark:border-white/5">
                <div class="text-2xl font-display font-extrabold ${accent(x.accent).text}">${esc(x.value)}</div>
                <div class="text-xs text-slate-600 dark:text-slate-300 mt-1 font-medium">${esc(x.label)}</div>
              </div>`).join('')}
            </div>
          </div>`,
  },

  text: {
    label: 'Đoạn văn',
    fields: [
      { name: 'eyebrow', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' },
      { name: 'title', kind: 'text' }, { name: 'paragraphs', kind: 'list', fields: [{ name: '', kind: 'rich' }] },
      { name: 'pillars', kind: 'list', fields: [{ name: 'title', kind: 'text' }, { name: 'desc', kind: 'text' }, { name: 'accent', kind: 'accent' }] },
    ],
    render: (b, ctx) => `
        <div data-block="${esc(b.id)}" class="${cls('bento-card', ctx.span, 'rounded-3xl p-6 sm:p-8 flex flex-col justify-between')}">
          <div class="relative z-10">${b.eyebrow ? eyebrow(b, ' mb-2') : ''}
            <h2 class="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              ${esc(b.title)}
            </h2>${list(b.paragraphs).map((p) => `
            <p class="mt-3 text-sm sm:text-[15px] text-slate-600 dark:text-slate-300/90 leading-relaxed">
              ${rich(p, { strong: STRONG })}
            </p>`).join('')}
          </div>${list(b.pillars).length ? `
          <div class="relative z-10 mt-6 pt-5 border-t border-slate-200/70 dark:border-white/10 grid grid-cols-3 gap-3">${list(b.pillars).map((x) => `
            <div>
              <div class="text-xs font-bold ${accent(x.accent).text}">${esc(x.title)}</div>
              <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${esc(x.desc)}</div>
            </div>`).join('')}
          </div>` : ''}
        </div>`,
  },

  cards: {
    label: 'Danh sách thẻ nhỏ',
    // layout "offers": a 4-up row of cards with a tag and a link (Dịch vụ); "grid": title, note and a 2-column grid of cards with an icon and a tag (Hành trình); otherwise a list of emoji cards (Giới thiệu)
    fields: [
      { name: 'layout', kind: 'choice', options: ['list', 'offers', 'grid', ''] }, { name: 'eyebrow', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' },
      { name: 'title', kind: 'text' }, { name: 'desc', kind: 'text' },
      { name: 'items', kind: 'list', fields: [{ name: 'emoji', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'title', kind: 'text' }, { name: 'tag', kind: 'text' }, { name: 'desc', kind: 'rich' }, { name: 'accent', kind: 'accent' }, { name: 'link', kind: 'group', fields: [{ name: 'label', kind: 'text' }, { name: 'href', kind: 'href' }] }] },
    ],
    render: (b, ctx) => b.layout === 'offers' ? offerCards(b, ctx) : b.layout === 'grid' ? `
        <div data-block="${esc(b.id)}" class="${cls('bento-card side-card', ctx.span, 'rounded-3xl p-6 sm:p-8 flex flex-col justify-between')}">
          <div class="relative z-10">${badge(b)}
            <h2 class="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              ${esc(b.title)}
            </h2>
            <p class="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              ${esc(b.desc)}
            </p>
            <div class="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">${list(b.items).map((x) => `
              <div class="p-4 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 ${accent(x.accent).hover} transition-all">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-xl ${accent(x.accent).chip} flex items-center justify-center shrink-0">
                    ${icon(x.icon, 'w-5 h-5')}
                  </div>
                  <div>
                    <h3 class="font-display font-bold text-sm text-slate-900 dark:text-white">${esc(x.title)}</h3>
                    <span class="text-[11px] font-medium ${accent(x.accent).text}">${esc(x.tag)}</span>
                  </div>
                </div>
                <p class="mt-2 text-xs text-slate-600 dark:text-slate-300/85 leading-relaxed">
                  ${rich(x.desc)}
                </p>
              </div>`).join('')}
            </div>
          </div>
        </div>` : `
        <div data-block="${esc(b.id)}" class="${cls('bento-card', ctx.span, 'rounded-3xl p-6 sm:p-8 flex flex-col justify-between')}">
          <div class="relative z-10 space-y-4">${b.eyebrow ? eyebrow(b) : ''}${list(b.items).map((x) => `
            <div class="p-4 rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
              <div class="flex items-center gap-2.5 font-display font-bold text-sm text-slate-900 dark:text-white">
                <span class="w-6 h-6 rounded-lg ${accent(x.accent).chip.split(' ')[0]} flex items-center justify-center text-xs">${esc(x.emoji)}</span>
                ${esc(x.title)}
              </div>
              <p class="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                ${rich(x.desc)}
              </p>
            </div>`).join('')}
          </div>
        </div>`,
  },

  pageTitle: {
    label: 'Tiêu đề trang',
    fields: [{ name: 'eyebrow', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' }, { name: 'title', kind: 'text' }, { name: 'desc', kind: 'text' }],
    render: (b, ctx) => `
      <div data-block="${esc(b.id)}" class="${cls(ctx.span, 'flex flex-col sm:flex-row sm:items-end justify-between gap-4')}">
        <div>${badge(b)}
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            ${esc(b.title)}
          </h1>
        </div>
        <p class="text-sm text-slate-600 dark:text-slate-400 max-w-md">
          ${esc(b.desc)}
        </p>
      </div>`,
  },

  skills: {
    label: 'Thanh kỹ năng',
    fields: [{ name: 'groups', kind: 'list', fields: [{ name: 'title', kind: 'text' }, { name: 'accent', kind: 'accent' },
      { name: 'items', kind: 'list', fields: [{ name: 'label', kind: 'text' }, { name: 'level', kind: 'number' }] }] }],
    render: (b, ctx) => `
      <div data-block="${esc(b.id)}" class="${cls('bento-card', ctx.span, 'rounded-3xl p-6 sm:p-8')}">
        <div class="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">${list(b.groups).map((g) => `
          <div class="space-y-4">
            <h2 class="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full ${accent(g.accent).bullet}"></span>
              ${esc(g.title)}
            </h2>${list(g.items).map((x) => `
            <div>
              <div class="flex justify-between text-xs font-semibold mb-1.5">
                <span class="text-slate-700 dark:text-slate-200">${esc(x.label)}</span>
              </div>
              <div class="h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                <div class="h-full rounded-full bg-gradient-to-r ${accent(g.accent).bar}" style="width: ${pct(x.level)}%"></div>
              </div>
            </div>`).join('')}
          </div>`).join('')}
        </div>
      </div>`,
  },

  timeline: {
    label: 'Dòng thời gian',
    fields: [
      { name: 'eyebrow', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' }, { name: 'title', kind: 'text' },
      { name: 'items', kind: 'list', fields: [{ name: 'year', kind: 'text' }, { name: 'yearNote', kind: 'text' }, { name: 'accent', kind: 'accent' },
        { name: 'tag', kind: 'text' }, { name: 'tagAccent', kind: 'accent' }, { name: 'title', kind: 'text' }, { name: 'desc', kind: 'rich' }] },
    ],
    render: (b, ctx) => `
        <div data-block="${esc(b.id)}" class="${cls('bento-card', ctx.span, 'rounded-3xl p-6 sm:p-8 flex flex-col justify-between')}">
          <div class="relative z-10">${badge(b)}
            <h1 class="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight mb-6">
              ${esc(b.title)}
            </h1>
            <div class="relative pl-6 border-l-2 border-indigo-500/30 dark:border-indigo-400/25 space-y-6">${list(b.items).map((x) => `
              <div data-year="${esc(x.year)}" class="relative">
                <span class="absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full ${accent(x.accent).dot}"></span>
                <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span class="text-xs font-extrabold uppercase tracking-wider ${accent(x.accent).text}">
                    ${esc(x.year)}${x.yearNote ? ` • ${esc(x.yearNote)}` : ''}
                  </span>${x.tag ? `
                  <span class="text-[11px] font-medium px-2.5 py-0.5 rounded-full ${accent(x.tagAccent || x.accent).tag}">
                    ${esc(x.tag)}
                  </span>` : ''}
                </div>
                <h2 class="font-display font-bold text-base text-slate-900 dark:text-white">
                  ${esc(x.title)}
                </h2>
                <p class="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300/90 leading-relaxed">
                  ${rich(x.desc, { tag: 'span', strong: 'font-semibold text-slate-800 dark:text-slate-200' })}
                </p>
              </div>`).join('')}
            </div>
          </div>
        </div>`,
  },

  projects: {
    label: 'Danh sách dự án',
    fields: [
      { name: 'eyebrow', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' }, { name: 'title', kind: 'text' },
      { name: 'filters', kind: 'list', fields: [{ name: 'key', kind: 'text' }, { name: 'label', kind: 'text' }] },
      { name: 'featuresTitle', kind: 'text' }, { name: 'closeLabel', kind: 'text' },
      { name: 'items', kind: 'list', fields: [
        { name: 'key', kind: 'text' }, { name: 'category', kind: 'text' }, { name: 'featured', kind: 'bool' }, { name: 'imageRight', kind: 'bool' },
        { name: 'illustration', kind: 'illustration' }, { name: 'accent', kind: 'accent' },
        { name: 'tags', kind: 'list', fields: [{ name: 'label', kind: 'text' }, { name: 'accent', kind: 'accent' }] },
        { name: 'title', kind: 'text' }, { name: 'desc', kind: 'text' },
        { name: 'features', kind: 'list', fields: [{ name: 'icon', kind: 'icon' }, { name: 'label', kind: 'text' }] },
        { name: 'note', kind: 'text' }, { name: 'link', kind: 'group', fields: [{ name: 'label', kind: 'text' }, { name: 'href', kind: 'href' }] }, { name: 'detailLabel', kind: 'text' }, { name: 'detailIcon', kind: 'icon' },
        { name: 'detail', kind: 'group', fields: [{ name: 'badge', kind: 'text' }, { name: 'title', kind: 'text' }, { name: 'desc', kind: 'text' },
          { name: 'features', kind: 'list', fields: [{ name: '', kind: 'text' }] }, { name: 'tags', kind: 'list', fields: [{ name: '', kind: 'text' }] }] },
      ] },
    ],
    render: (b, ctx) => {
      const items = list(b.items);
      const count = (f) => (f === 'all' ? items.length : items.filter((x) => String(x.category).split(/\s+/).includes(f)).length);
      return `
      <div data-block="${esc(b.id)}" class="${cls(ctx.span)}">
      <div class="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>${badge(b)}
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            ${esc(b.title)}
          </h1>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-sm self-start md:self-auto">${list(b.filters).map((f, i) => `
          <button
            type="button"
            data-filter="${esc(f.key)}"
            data-action="filter" data-arg="${esc(f.key)}" aria-pressed="${i === 0}"
            class="project-filter-btn px-3.5 py-1.5 rounded-xl text-xs ${i === 0 ? 'font-bold bg-indigo-600 text-white shadow-sm' : 'font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'} transition-all"
          >
            ${esc(f.label)} (${count(f.key)})
          </button>`).join('')}
        </div>
      </div>
      <div id="projects-grid" class="grid grid-cols-1 md:grid-cols-2 gap-6">${items.map((x) => projectCard(x, ctx)).join('')}
      </div>
      </div>`;
    },
  },

  resources: {
    label: 'Tài nguyên tặng',
    // mt-2: 32px under the cards above it; an item with a file gets a download link, else "Nhận mẫu" opens Liên hệ with the topic and the message filled in ({name} = the resource's name; js/home.js requestResource)
    fields: [
      { name: 'eyebrow', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' }, { name: 'note', kind: 'text' },
      { name: 'title', kind: 'text' }, { name: 'desc', kind: 'text' }, { name: 'buttonLabel', kind: 'text' }, { name: 'downloadLabel', kind: 'text' }, { name: 'message', kind: 'text' }, { name: 'toast', kind: 'text' },
      { name: 'items', kind: 'list', fields: [{ name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' }, { name: 'title', kind: 'text' }, { name: 'desc', kind: 'text' }, { name: 'file', kind: 'href', upload: true }, { name: 'name', kind: 'text' }, { name: 'topic', kind: 'text' }] },
    ],
    render: (b, ctx) => {
      const fill = (t, x) => String(t ?? '').replaceAll('{name}', x.name ?? '');
      return `
        <div data-block="${esc(b.id)}" class="${cls('bento-card', ctx.span, 'mt-2 rounded-3xl p-6 sm:p-8 flex flex-col justify-between')}">
          <div class="relative z-10">
            <div class="flex items-center justify-between gap-2 mb-2">
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${accent(b.accent).soft} text-xs font-bold">
                ${icon(b.icon, 'w-3.5 h-3.5')}
                ${esc(b.eyebrow)}
              </span>
              <span class="text-xs text-slate-600 dark:text-slate-400">${esc(b.note)}</span>
            </div>
            <h2 class="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              ${esc(b.title)}
            </h2>
            <p class="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              ${esc(b.desc)}
            </p>
            <div class="mt-5 space-y-3">${list(b.items).map((x) => `
              <div class="p-4 rounded-2xl bg-white/85 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex items-start gap-3">
                  <div class="w-10 h-10 rounded-xl ${accent(x.accent).chip} flex items-center justify-center shrink-0 mt-0.5">
                    ${icon(x.icon, 'w-5 h-5')}
                  </div>
                  <div>
                    <h3 class="font-display font-bold text-sm text-slate-900 dark:text-white">
                      ${esc(x.title)}
                    </h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      ${esc(x.desc)}
                    </p>
                  </div>
                </div>
                ${x.file && safeHref(x.file) === x.file ? `<a
                  href="${esc(x.file)}"${x.file.startsWith('/') ? ' download' : ' target="_blank" rel="noopener"'}
                  class="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl ${accent(x.accent).solid} text-white text-xs font-semibold transition-colors"
                >
                  <i data-lucide="download" class="w-3.5 h-3.5"></i>
                  <span>${esc(b.downloadLabel || 'Tải về')}</span>
                </a>` : `<button
                  type="button"
                  data-action="resource" data-arg="${esc(x.name)}" data-topic="${esc(x.topic)}" data-message="${esc(fill(b.message, x))}" data-toast="${esc(fill(b.toast, x))}"
                  class="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl ${accent(x.accent).solid} text-white text-xs font-semibold transition-colors"
                >
                  <i data-lucide="download" class="w-3.5 h-3.5"></i>
                  <span>${esc(b.buttonLabel)}</span>
                </button>`}
              </div>`).join('')}
            </div>
          </div>
        </div>`;
    },
  },

  articles: {
    label: 'Bài viết',
    // the cards (mt-2: 32px under the page title, css/tailwind.css has no gap-8); "Đọc toàn văn" opens the window js/home.js fills from site-data articles
    fields: [
      { name: 'readLabel', kind: 'text' }, { name: 'authorLabel', kind: 'text' }, { name: 'author', kind: 'text' }, { name: 'closeLabel', kind: 'text' },
      { name: 'items', kind: 'list', fields: [
        { name: 'key', kind: 'text' }, { name: 'category', kind: 'text' }, { name: 'accent', kind: 'accent' }, { name: 'readTime', kind: 'text' }, { name: 'date', kind: 'text' },
        { name: 'title', kind: 'text' }, { name: 'summary', kind: 'text' }, { name: 'paragraphs', kind: 'list', fields: [{ name: '', kind: 'text' }] },
      ] },
    ],
    render: (b, ctx) => `
      <div data-block="${esc(b.id)}" class="${cls(ctx.span, 'mt-2 grid grid-cols-1 md:grid-cols-3 gap-6')}">${list(b.items).map((x) => `
        <article class="bento-card rounded-3xl p-6 flex flex-col justify-between group">
          <div class="relative z-10">
            <div class="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 mb-3">
              <span class="px-2.5 py-1 rounded-full ${accent(x.accent).pale} font-semibold">
                ${esc(x.category)}
              </span>
              <span class="inline-flex items-center gap-1">
                <i data-lucide="clock" class="w-3.5 h-3.5"></i>
                ${esc(x.readTime)}
              </span>
            </div>
            <h2 class="font-display text-lg font-bold text-slate-900 dark:text-white ${accent(x.accent).title} transition-colors leading-snug">
              ${esc(x.title)}
            </h2>
            <p class="mt-2.5 text-sm text-slate-600 dark:text-slate-300/90 leading-relaxed">
              ${esc(x.summary)}
            </p>
          </div>
          <div class="relative z-10 mt-6 pt-4 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between">
            <span class="text-xs text-slate-600 dark:text-slate-400">${esc(x.date)}</span>
            <button
              type="button"
              data-action="article" data-arg="${esc(x.key)}"
              class="inline-flex items-center gap-1.5 text-xs font-bold ${accent(x.accent).text} hover:underline"
            >
              <span>${esc(b.readLabel)}</span>
              <i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </article>`).join('')}
      </div>`,
  },

  faq: {
    label: 'Câu hỏi thường gặp',
    // questions are numbered in the order shown; open: shown expanded when the page loads
    fields: [
      { name: 'eyebrow', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' }, { name: 'title', kind: 'text' }, { name: 'desc', kind: 'text' },
      { name: 'items', kind: 'list', fields: [{ name: 'q', kind: 'text' }, { name: 'a', kind: 'rich' }, { name: 'open', kind: 'bool' }] },
    ],
    render: (b, ctx) => `
        <div data-block="${esc(b.id)}" class="${cls('bento-card', ctx.span, 'rounded-3xl p-6 sm:p-8')}">
          <div class="relative z-10">${badge(b)}
            <h1 class="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight mb-2">
              ${esc(b.title)}
            </h1>
            <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mb-6">
              ${esc(b.desc)}
            </p>
            <div class="space-y-3" id="faq-accordion">${list(b.items).map((x, i) => `
              <div class="faq-item rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 overflow-hidden">
                <button
                  type="button"
                  data-action="faq"
                  aria-expanded="${x.open === true}"
                  class="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 font-display font-bold text-sm text-slate-900 dark:text-white"
                >
                  <span>${i + 1}. ${esc(x.q)}</span>
                  <i data-lucide="chevron-down" class="faq-icon w-4 h-4 text-indigo-500 shrink-0 transition-transform duration-300${x.open === true ? ' rotate-180' : ''}"></i>
                </button>
                <div class="faq-content${x.open === true ? '' : ' hidden'} px-4 pb-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300/90 leading-relaxed">
                  ${rich(x.a, { strong: 'text-slate-800 dark:text-slate-200' })}
                </div>
              </div>`).join('')}
            </div>
          </div>
        </div>`,
  },

  contactForm: {
    label: 'Form liên hệ',
    // ids stay fixed: js/home.js sends the form to /api/contact; topics: the choices of the topic box (resources prefill one of them)
    fields: [
      { name: 'eyebrow', kind: 'text' }, { name: 'icon', kind: 'icon' }, { name: 'accent', kind: 'accent' }, { name: 'title', kind: 'text' }, { name: 'desc', kind: 'text' },
      { name: 'labels', kind: 'group', fields: [{ name: 'name', kind: 'text' }, { name: 'contact', kind: 'text' }, { name: 'topic', kind: 'text' }, { name: 'message', kind: 'text' }] },
      { name: 'placeholders', kind: 'group', fields: [{ name: 'name', kind: 'text' }, { name: 'contact', kind: 'text' }, { name: 'message', kind: 'text' }] },
      { name: 'topics', kind: 'list', fields: [{ name: '', kind: 'text' }] }, { name: 'submitLabel', kind: 'text' }, { name: 'successTitle', kind: 'text' },
    ],
    render: (b, ctx) => {
      const L = b.labels || {}, P = b.placeholders || {};
      return `
        <div data-block="${esc(b.id)}" class="${cls('bento-card', ctx.span, 'rounded-3xl p-6 sm:p-8 flex flex-col justify-between')}">
          <div class="relative z-10">${badge(b)}
            <h2 class="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight mb-2">
              ${esc(b.title)}
            </h2>
            <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mb-6">
              ${esc(b.desc)}
            </p>
            <form id="quick-contact-form" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label for="contact-name" class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ${esc(L.name)}
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    maxlength="100"
                    autocomplete="name"
                    placeholder="${esc(P.name)}"
                    class="w-full px-4 py-2.5 rounded-2xl bg-slate-100/85 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label for="contact-email" class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ${esc(L.contact)}
                  </label>
                  <input
                    id="contact-email"
                    type="text"
                    required
                    maxlength="150"
                    autocomplete="email"
                    placeholder="${esc(P.contact)}"
                    class="w-full px-4 py-2.5 rounded-2xl bg-slate-100/85 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label for="contact-topic" class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  ${esc(L.topic)}
                </label>
                <select
                  id="contact-topic"
                  class="w-full px-4 py-2.5 rounded-2xl bg-slate-100/85 dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >${list(b.topics).map((x) => `
                  <option value="${esc(x)}">${esc(x)}</option>`).join('')}
                </select>
              </div>

              <div>
                <label for="contact-message" class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  ${esc(L.message)}
                </label>
                <textarea
                  id="contact-message"
                  rows="3"
                  required
                  maxlength="3500"
                  placeholder="${esc(P.message)}"
                  class="w-full px-4 py-2.5 rounded-2xl bg-slate-100/85 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                ></textarea>
              </div>
              <input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="hidden" />
              <div id="contact-turnstile"></div>

              <button
                type="submit"
                class="w-full py-3.5 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-display font-bold text-sm shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5 active:scale-[0.99]"
              >
                <i data-lucide="send" class="w-4 h-4"></i>
                <span>${esc(b.submitLabel)}</span>
              </button>
            </form>
            <div id="contact-success-box" class="hidden mt-4 p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm">
              <div class="flex items-start gap-2.5">
                <span class="text-base">✅</span>
                <div>
                  <p id="contact-success-title" class="font-bold">${esc(b.successTitle)}</p>
                  <p id="contact-success-detail" class="mt-1 opacity-90"></p>
                </div>
              </div>
            </div>
          </div>
        </div>`;
    },
  },
};

// 4-up row of offer cards (cards block, layout "offers")
function offerCards(b, ctx) {
  return `
        <div data-block="${esc(b.id)}" class="${cls(ctx.span, 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5')}">${list(b.items).map((x) => `
          <div class="bento-card rounded-3xl p-6 flex flex-col justify-between">
            <div class="relative z-10">
              <div class="w-11 h-11 rounded-2xl ${accent(x.accent).chip} flex items-center justify-center mb-4">
                ${icon(x.icon, 'w-5 h-5')}
              </div>
              <h2 class="font-display font-bold text-base text-slate-900 dark:text-white">
                ${esc(x.title)}
              </h2>
              <p class="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300/90 leading-relaxed">
                ${rich(x.desc)}
              </p>
            </div>
            <div class="relative z-10 mt-5 pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs">
              <span class="font-semibold ${accent(x.accent).text}">${esc(x.tag)}</span>${x.link ? `
              <a href="${href(ctx, x.link.href)}" class="whitespace-nowrap font-bold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400">${esc(x.link.label)}</a>` : ''}
            </div>
          </div>`).join('')}
        </div>`;
}

// the window "Đọc toàn văn" opens; js/home.js fills it from site-data articles
export function renderArticleModal(b) {
  return `
  <div
    id="article-modal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-article-title"
    class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
  >
    <div class="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden">
      <div class="px-6 sm:px-8 pt-6 pb-4 border-b border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-4">
        <div>
          <div class="flex flex-wrap items-center gap-2 mb-2">
            <span id="modal-article-category" class="px-3 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-bold">
              Chuyên mục
            </span>
            <span id="modal-article-meta" class="text-xs text-slate-500 dark:text-slate-400">
              Ngày đăng • Thời gian đọc
            </span>
          </div>
          <h2 id="modal-article-title" class="font-display text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">
            Tiêu đề bài viết
          </h2>
        </div>

        <button
          type="button"
          data-action="close" data-arg="article-modal"
          aria-label="Đóng bài viết"
          class="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition-colors"
        >
          <i data-lucide="x" class="w-4 h-4"></i>
        </button>
      </div>
      <div id="modal-article-body" class="px-6 sm:px-8 py-5 overflow-y-auto space-y-4 text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed">
      </div>
      <div class="px-6 sm:px-8 py-4 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 flex items-center justify-between gap-3">
        <span class="text-xs text-slate-500 dark:text-slate-400">
          ${esc(b.authorLabel)} <strong class="text-slate-800 dark:text-slate-200">${esc(b.author)}</strong>
        </span>
        <button
          type="button"
          data-action="close" data-arg="article-modal"
          class="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
        >
          ${esc(b.closeLabel)}
        </button>
      </div>
    </div>
  </div>
  `;
}

// one card of the projects block; a featured card spans both columns, picture beside the text
function projectCard(x, ctx) {
  const a = accent(x.accent), pic = own(ILLUSTRATIONS, x.illustration) || { bg: '', svg: '' }, f = x.featured === true, right = f && x.imageRight === true;
  const top = (h) => (x.link ? `href="${href(ctx, x.link.href)}"${h}` : '');
  const tags = `
              <div class="flex flex-wrap gap-1.5 mb-3">${list(x.tags).map((t) => `
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${accent(t.accent).pill}">
                  ${esc(t.label)}
                </span>`).join('')}
              </div>`;
  const text = `${tags}
              <h2 class="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white ${a.title} transition-colors">
                ${esc(x.title)}
              </h2>
              <p class="mt-2 text-sm text-slate-600 dark:text-slate-300/90 leading-relaxed">
                ${esc(x.desc)}
              </p>${list(x.features).length ? `
              <ul class="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">${list(x.features).map((it) => `
                <li class="flex items-center gap-1.5">${icon(it.icon, `w-3.5 h-3.5 ${a.icon} shrink-0`)}${esc(it.label)}</li>`).join('')}
              </ul>` : ''}`;
  const picture = `
            <div class="relative h-48${f ? ' md:h-56' : ''} rounded-2xl bg-gradient-to-br ${pic.bg} p-4 mb-5${f ? ' md:mb-0' : ''}${right ? ' md:order-2' : ''} overflow-hidden flex items-center justify-center">
              <div class="absolute inset-0 opacity-20 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:14px_14px]"></div>
              ${pic.svg}
            </div>`;
  const detailBtn = (primary) => (!x.detail ? '' : `
              <button
                type="button"
                data-action="project" data-arg="${esc(x.key)}"
                class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl ${primary ? `bg-slate-900 dark:bg-white text-white dark:text-slate-900 ${a.btn} dark:hover:text-slate-950` : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15'} text-xs font-semibold transition-all"
              >
                <span>${esc(x.detailLabel)}</span>${primary && x.detailIcon ? `
                ${icon(x.detailIcon, 'w-3.5 h-3.5')}` : ''}
              </button>`); // no detail window: no button that would open an empty one
  const note = `<span class="text-xs font-medium text-slate-500 dark:text-slate-400">${esc(x.note)}</span>`;
  const foot = f ? `
          <div class="relative z-10 mt-6 pt-4 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            ${note}
            <div class="flex items-center gap-2">${detailBtn(false)}${x.link ? `
              <a
                ${top('\n                target="_top"')}
                class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 ${a.btn} dark:hover:text-slate-950 text-xs font-semibold transition-all"
              >
                <span>${esc(x.link.label)}</span>
                <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
              </a>` : ''}
            </div>
          </div>` : `
          <div class="relative z-10 mt-6 pt-4 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between">
            ${x.link ? `<a ${top(' target="_top"')} class="inline-flex items-center gap-1 text-xs font-semibold ${a.link} hover:underline">${esc(x.link.label)} <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i></a>` : note}${detailBtn(true)}
          </div>`;
  return `
        <article data-category="${esc(x.category)}" class="project-card bento-card rounded-3xl p-6 flex flex-col justify-between group transition-all duration-300${f ? ' md:col-span-2' : ''}">${f ? `
          <div class="relative z-10 md:grid md:grid-cols-2 md:gap-8 md:items-center">${picture}
            <div${right ? ' class="md:order-1"' : ''}>${text}
            </div>
          </div>` : `
          <div class="relative z-10">${picture}${text}
          </div>`}${foot}
        </article>`;
}

// the window "Xem chi tiết" opens; js/home.js fills it from site-data projects
export function renderProjectModal(b) {
  return `
  <div
    id="project-modal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-project-title"
    class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md transition-opacity"
  >
    <div class="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl p-6 sm:p-8">
      <button
        type="button"
        data-action="close" data-arg="project-modal"
        aria-label="Đóng cửa sổ"
        class="absolute top-5 right-5 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
      >
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
      <div id="modal-project-badge" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-bold mb-3">
        Chi tiết dự án
      </div>
      <h2 id="modal-project-title" class="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white pr-8">
        Tên dự án
      </h2>
      <p id="modal-project-desc" class="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        Mô tả chi tiết dự án...
      </p>
      <div class="mt-5">
        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
          ${esc(b.featuresTitle)}
        </h3>
        <ul id="modal-project-features" class="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
        </ul>
      </div>
      <div class="mt-5 pt-4 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div id="modal-project-tags" class="flex flex-wrap gap-1.5">
        </div>
        <button
          type="button"
          data-action="close" data-arg="project-modal"
          class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
        >
          ${esc(b.closeLabel)}
        </button>
      </div>
    </div>
  </div>
  `;
}

function renderList(blocks, ctx) {
  return blocks.filter((b) => b && !b.hidden && own(BLOCK_TYPES, b.type)).map((b) => BLOCK_TYPES[b.type].render(b, ctx)).join('');
}

// the blocks of one section page, in order; hidden blocks and unknown types are left out
export function renderBlocks(page, ctx) {
  const spans = own(SPAN, page.grid?.bp) || SPAN.md;
  return list(page.blocks).filter((b) => b && own(BLOCK_TYPES, b.type))
    .map((b) => BLOCK_TYPES[b.type].render(b, { ...ctx, span: own(spans, b.width) || spans[12] })).join('') + '\n      ';
}
