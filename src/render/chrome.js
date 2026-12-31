// Parts shared by several pages: top bar with the tools menu and the phone menu, footers, coffee window, 404, meta.
// The markup is the one the pages had before they were built from data (same classes, same ids, same data-action),
// so css/ and js/ work unchanged.
import { esc, rich, safeHref } from './util.js';
import { OG_IMAGES } from './images.js';
import { icon } from './icon.js';
import { link } from './routes.js';

// a link from the data: a site path ("/tools/pdf-pro/") becomes the file's own relative link, anything else is checked
export function siteLink(route, href) {
  const h = safeHref(href);
  return h.startsWith('/') && route.base !== '/' ? link(route, h.slice(1)) : h;
}
const toolAttrs = (route, t) => t.open === 'tab'
  ? `href="${esc(safeHref(t.href))}" target="_blank" rel="noopener"`
  : `href="${esc(siteLink(route, t.href))}"`;

// "Công cụ khác" in the footer of Studio: the other tools shown in the menu
export function renderOtherTools(data, route) {
  const tools = data.site.tools.filter((t) => !t.hidden && t.href !== '/' + route.self);
  return tools.length ? `Công cụ khác: ${tools.map((t) => `<a ${toolAttrs(route, t)}>${esc(t.name)}</a>`).join(' • ')}` : '';
}

export function renderHeader(data, route) {
  const h = data.site.header, home = route.variant === 'home', shell = home || route.shell;
  const nav = h.nav.filter((n) => !n.hidden);
  const tools = data.site.tools.filter((t) => !t.hidden);
  const navHref = (key) => (home ? `#${key}` : link(route, `#${key}`));
  const logo = shell
    ? `<span class="logo-spin-wrap" aria-hidden="true"><span class="logo-inner font-display text-slate-900 dark:text-white">${esc(h.logo)}</span></span>`
    : `<div class="relative w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-600 via-indigo-500 to-sky-400 flex items-center justify-center text-white font-display font-extrabold text-sm shadow-md shadow-indigo-500/30 group-hover:scale-105 group-hover:rotate-3 transition-all">
          ${esc(h.logo)}
          <span class="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-slate-900"></span>
        </div>`;
  const news = esc(link(route, 'tin/'));
  const pill = (n) => `
        <a href="${esc(navHref(n.key))}" class="nav-pill-item text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-white hover:bg-white/90">
          ${icon(n.icon, 'w-3.5 h-3.5 opacity-80')}
          <span>${esc(n.label)}</span>
        </a>`;
  const toolsMenu = !tools.length ? '' : `
        <div class="nav-tools relative">
          <button type="button" id="nav-tools-btn" aria-haspopup="true" aria-expanded="false" aria-controls="nav-tools-menu" class="nav-pill-item text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-white hover:bg-white/90">
            ${icon(h.toolsMenu.icon, 'w-3.5 h-3.5 opacity-80')}
            <span>${esc(h.toolsMenu.label)}</span>
            <svg class="nav-tools-caret w-3 h-3 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <div id="nav-tools-menu" class="nav-tools-menu absolute right-0 top-full pt-3">
            <div class="w-64 p-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-900/10 dark:border-white/10 shadow-xl flex flex-col gap-0.5">${tools.map((t) => `
                <a ${toolAttrs(route, t)} class="flex items-start gap-3 px-3 py-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10">
                  ${icon(t.icon, 'w-4 h-4 mt-0.5 shrink-0 text-indigo-500 dark:text-indigo-400')}
                  <span class="flex flex-col"><span class="text-sm font-semibold">${esc(t.name)}</span><span class="text-xs text-slate-500 dark:text-slate-400">${esc(t.desc)}</span></span>
                </a>`).join('')}
            </div>
          </div>
        </div>`;
  // the tools button stands after the nav item named in toolsMenu.after (hidden or not), at the end when that item is gone
  const at = h.nav.findIndex((n) => n.key === h.toolsMenu.after);
  const before = at < 0 ? nav : nav.filter((n) => h.nav.indexOf(n) <= at);
  const after = at < 0 ? [] : nav.filter((n) => h.nav.indexOf(n) > at);
  const mobileLink = (href, ic, label) => `
        <a ${href} class="mobile-nav-link flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-500/10">
          ${icon(ic, 'w-4 h-4 opacity-75')}
          <span>${esc(label)}</span>
        </a>`;
  return `
  <header id="main-header" class="fixed top-4 inset-x-0 z-40 px-4 transition-all duration-300">
    <nav id="main-navbar" aria-label="${esc(h.navLabel)}" ${shell ? 'style="--delay: 0.05s;" class="hs-reveal ' : 'class="'}liquid-glass-nav max-w-6xl mx-auto rounded-full px-3 sm:px-4 py-2 flex items-center justify-between gap-2 transition-all duration-300">
      <a href="${esc(home ? (data.news ? './' : '#top') : link(route, ''))}" class="flex items-center gap-2.5 group focus:outline-none shrink-0">
        ${logo}
        <div class="flex flex-col">
          <span class="font-display font-bold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white leading-none">
            ${esc(h.brand)}<span class="text-indigo-600 dark:text-indigo-400">${esc(h.brandAccent)}</span>
          </span>
          <span class="text-[10px] text-slate-500 dark:text-slate-400 font-medium hidden sm:inline-block mt-0.5">
            ${esc(h.tagline)}
          </span>
        </div>
      </a>
${route.bareHeader ? '' : `
      <div class="hidden xl:flex items-center gap-0.5 bg-slate-900/[0.04] dark:bg-white/[0.06] p-1 rounded-full border border-slate-900/[0.06] dark:border-white/[0.08]">
        <a href="${news}" class="nav-pill-item text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-white hover:bg-white/90">
          ${icon('book-open-text', 'w-3.5 h-3.5 opacity-80')}
          <span>Tin tức</span>
        </a>${before.map(pill).join('')}${toolsMenu}${after.map(pill).join('')}
      </div>
`}
      <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          id="theme-toggle"
          type="button"
          aria-label="${esc(h.themeTitle)}" title="${esc(h.themeTitle)}"
          class="w-9 h-9 rounded-full flex items-center justify-center bg-slate-900/[0.04] hover:bg-slate-900/[0.08] dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-amber-300 border border-slate-900/[0.06] dark:border-white/10 transition-all active:scale-95"
        >
          <i data-lucide="sun" class="w-4 h-4 hidden dark:block"></i>
          <i data-lucide="moon" class="w-4 h-4 block dark:hidden"></i>
        </button>${route.bareHeader ? '' : `
        <button
          id="mobile-menu-btn"
          type="button"
          aria-label="${esc(h.menuTitle)}"
          class="xl:hidden w-9 h-9 rounded-full flex items-center justify-center bg-slate-900/[0.04] hover:bg-slate-900/[0.08] dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 border border-slate-900/[0.06] dark:border-white/10 transition-all"
        >
          <i data-lucide="menu" class="w-4 h-4"></i>
        </button>`}
      </div>
    </nav>
${route.bareHeader ? '' : `
    <div id="mobile-menu" class="hidden xl:hidden liquid-glass-nav no-scrollbar max-w-6xl mx-auto mt-2 rounded-3xl p-3 max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain">
      <div class="grid sm:grid-cols-2 gap-1">${mobileLink(`href="${news}"`, 'book-open-text', 'Tin tức')}${nav.map((n) => mobileLink(`href="${esc(navHref(n.key))}"`, n.icon, n.label)).join('')}
      </div>${tools.length ? `
      <p class="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">${esc(h.toolsMenu.label)}</p>
      <div class="grid sm:grid-cols-2 gap-1">${tools.map((t) => mobileLink(toolAttrs(route, t), t.icon, t.name)).join('')}
      </div>` : ''}
    </div>
`}  </header>
  `;
}

// a link with an info text is not ready yet: it stays on the page ("#top") and only shows that text
const infoHref = (href, info) => (info ? '#top' : esc(safeHref(href)));
const infoAction = (info) => (info ? ` data-action="info" data-arg="${esc(info)}"` : '');

export function renderFooter(data, route) {
  const f = data.site.footer, h = data.site.header;
  if (route.variant === 'home' || route.shell) return `
  <footer id="main-footer" class="fixed bottom-4 inset-x-0 z-40 px-4">
    <div style="--delay: 0.3s;" class="hs-reveal liquid-glass-nav max-w-6xl mx-auto rounded-full pl-1.5 pr-1.5 py-1.5 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
      <button type="button" data-action="coffee" title="${esc(f.coffeeHint)}" class="hs-coffee shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full font-semibold text-white">
        <i data-lucide="coffee" class="w-4 h-4"></i><span>${esc(f.coffeeButton)}</span>
      </button>
      <p class="truncate flex-1 min-w-0">
        <span class="hidden sm:inline">© ${esc(f.year)} <strong class="text-slate-700 dark:text-slate-200">${esc(f.owner)}</strong> · </span><a href="${link(route, 'quyen-rieng-tu/')}" target="_top" class="hover:underline">Quyền riêng tư</a><span class="hidden sm:inline"> · ${esc(f.place)}</span>
      </p>
      <div class="flex items-center gap-0.5 shrink-0">
        <a href="mailto:${esc(f.email)}" aria-label="Email ${esc(f.email)}" title="${esc(f.email)}" class="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 font-semibold transition-all">
          <i data-lucide="mail" class="w-4 h-4"></i><span class="hidden md:inline">${esc(f.email)}</span>
        </a>${f.website ? `
        <a href="${esc(safeHref(f.website))}" aria-label="Website ${esc(h.tagline)}" title="${esc(f.websiteTitle)}" class="hidden sm:flex w-8 h-8 rounded-full hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 items-center justify-center transition-all"><i data-lucide="globe" class="w-4 h-4"></i></a>` : ''}${f.github ? `
        <a href="${infoHref(f.github, f.githubInfo)}" aria-label="GitHub ${esc(f.owner)}" title="GitHub"${infoAction(f.githubInfo)} class="hidden sm:flex w-8 h-8 rounded-full hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 items-center justify-center transition-all"><i data-lucide="code-xml" class="w-4 h-4"></i></a>` : ''}
        <button type="button" aria-label="${esc(f.shareLabel)}" title="${esc(f.shareLabel)}" data-action="share" class="flex w-8 h-8 rounded-full hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 items-center justify-center transition-all"><i data-lucide="share-2" class="w-4 h-4"></i></button>
        <a href="#top" aria-label="${esc(f.topLabel)}" title="${esc(f.topLabel)}" class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-slate-900/5 hover:bg-indigo-600 text-slate-700 hover:text-white dark:bg-white/10 dark:hover:bg-indigo-600 dark:text-slate-200 font-semibold transition-all">
          <i data-lucide="arrow-up" class="w-3.5 h-3.5"></i><span class="hidden sm:inline">${esc(f.topLabel)}</span>
        </a>
      </div>
    </div>
  </footer>
  `;
  const btn = 'w-10 h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all';
  const pageBtn = (href, info, label, title, ic) => `
              <a
                href="${infoHref(href, info)}"
                aria-label="${esc(label)}"${info ? '\n               ' + infoAction(info) : ''}
                class="${btn}"
                title="${esc(title)}"
              >
                <i data-lucide="${ic}" class="w-4 h-4"></i>
              </a>`;
  return `
      <footer class="pt-2">
        <div class="bento-card rounded-3xl p-6 sm:p-8">
          <div class="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-6 border-b border-slate-200/70 dark:border-white/10">
            <div>
              <div class="flex items-center gap-2.5 mb-2">
                <div class="w-8 h-8 rounded-full bg-indigo-600 text-white font-display font-extrabold text-sm flex items-center justify-center">
                  ${esc(h.logo)}
                </div>
                <span class="font-display font-bold text-lg text-slate-900 dark:text-white">
                  ${esc(f.owner)} <span class="text-slate-600 dark:text-slate-400 font-normal text-sm">• ${esc(f.fullName)}</span>
                </span>
              </div>
              <p class="text-sm text-slate-600 dark:text-slate-400 max-w-md">
                ${esc(f.intro)}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2.5">
              <a
                href="mailto:${esc(f.email)}"
                class="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-indigo-600 text-slate-700 hover:text-white dark:bg-white/5 dark:hover:bg-indigo-600 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-all"
              >
                <i data-lucide="mail" class="w-4 h-4"></i>
                <span>${esc(f.email)}</span>
              </a>${f.website ? `
              <a
                href="${esc(safeHref(f.website))}"
                aria-label="Website ${esc(h.tagline)}"
                class="${btn}"
                title="${esc(f.websiteTitle)}"
              >
                <i data-lucide="globe" class="w-4 h-4"></i>
              </a>` : ''}${f.github ? pageBtn(f.github, f.githubInfo, `GitHub ${f.owner}`, 'GitHub', 'code-xml') : ''}${f.social ? pageBtn(f.social, f.socialInfo, f.socialLabel, f.socialTitle, 'share-2') : ''}
            </div>
          </div>
          <div class="relative z-10 pt-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <p>
              © ${esc(f.year)} <strong class="text-slate-700 dark:text-slate-200">${esc(f.owner)}</strong> ${esc(f.place)} · <a href="${link(route, 'quyen-rieng-tu/')}" target="_top" class="hover:underline">Quyền riêng tư</a>
            </p>
            <button
              type="button"
              data-action="top"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-100 hover:bg-indigo-600 text-slate-700 hover:text-white dark:bg-white/10 dark:hover:bg-indigo-600 dark:text-slate-200 font-semibold transition-all"
            >
              <span>${esc(f.topLabel)}</span>
              <i data-lucide="arrow-up" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
      </footer>
      `;
}

// the transfer for n cups, as js/main.js coffeeQr() builds it in the browser
export function coffeeTransfer(c, cups) {
  const amount = cups * c.price, note = String(c.note).replace('{cups}', cups);
  return { amount, note, src: `https://img.vietqr.io/image/${encodeURIComponent(c.bankCode)}-${encodeURIComponent(c.account)}-qr_only.png?amount=${amount}&addInfo=${encodeURIComponent(note)}&accountName=${encodeURIComponent(c.holder)}` };
}
const vnd = (n) => `${Number(n).toLocaleString('vi-VN')} VNĐ`;
const COPY_SVG = '<svg class="svg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

export function renderCoffee(data, route) {
  const c = data.site.coffee, H = route.coffeeH || 'h3';
  // no account to show (src/content.js could not read the saved content): Studio's button goes to the home page, the others open this note
  if (!c) return route.variant === 'studio' ? '' : `
  <div id="coffee-modal" role="dialog" aria-modal="true" aria-labelledby="modal-coffee-title" class="fixed inset-0 z-50 hidden items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md">
    <div class="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-amber-500/30 dark:border-white/15 shadow-2xl p-6 sm:p-8 text-center">
      <${H} id="modal-coffee-title" class="font-display text-xl font-extrabold text-slate-900 dark:text-white">Chưa lấy được thông tin chuyển khoản</${H}>
      <p class="mt-4 text-sm leading-relaxed text-slate-800 dark:text-slate-100">Máy chủ đang gián đoạn. Bạn tải lại trang sau ít phút nhé.</p>
      <button type="button" data-action="close" data-arg="coffee-modal" class="mt-5 w-full py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-display font-bold text-xs sm:text-sm hover:opacity-90 transition-opacity">Đóng</button>
    </div>
  </div>
  `;
  const L = c.labels, one = coffeeTransfer(c, 1);
  if (route.variant === 'studio') return `
  <div id="coffeeModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="coffeeTitle">
    <div class="modal-box coffee-box">
      <div class="flex items-center justify-between mb-3">
        <${H} id="coffeeTitle" style="margin:0; font-size:15px;">${esc(c.studioTitle)}</${H}>
        <button id="coffeeCloseBtn" class="btn btn-sm btn-ghost">${esc(L.close)}</button>
      </div>
      <p class="coffee-intro mb-3">${rich(c.invite)} <strong class="coffee-thanks">${esc(c.thanks)}</strong></p>
      <div class="flex flex-wrap items-center justify-center gap-2 mb-3">${c.cups.map((n) => `
        <button class="btn btn-sm coffee-cup" data-cups="${esc(n)}">${esc(n)} ${esc(L.cup)}</button>`).join('')}
        <label class="coffee-custom">${esc(L.other)} <input id="coffeeCustom" type="number" min="1" max="100" inputmode="numeric" placeholder="10" aria-label="Số ly tùy chọn (1–100)" /> ${esc(L.cup)}</label>
      </div>
      <div class="coffee-qr"><img id="coffeeQr" width="220" height="220" alt="Mã VietQR ${esc(c.bankShort)} ${esc(c.account)}" /></div>
      <div class="sub-panel text-sm">
        <div class="coffee-row"><span class="text-muted">${esc(L.amount)}</span><strong id="coffeeAmount" class="tabular">${vnd(c.price)}</strong></div>
        <div class="coffee-row"><span class="text-muted">${esc(L.bank)}</span><span>${esc(c.bankName)}</span></div>
        <div class="coffee-row"><span class="text-muted">${esc(L.holder)}</span><span>${esc(c.holder)}</span></div>
        <div class="coffee-row"><span class="text-muted">${esc(L.account)}</span><button id="coffeeCopyAcc" class="btn btn-sm btn-ghost tabular" title="Sao chép số tài khoản">${esc(c.account)} ${COPY_SVG}</button></div>
        <div class="coffee-row"><span class="text-muted">${esc(L.noteShort)}</span><button id="coffeeCopyNote" class="btn btn-sm btn-ghost" title="Sao chép nội dung chuyển khoản"><span id="coffeeNote">${esc(one.note)}</span> ${COPY_SVG}</button></div>
      </div>
      <button id="coffeeDoneBtn" class="btn btn-primary w-full mt-3">${esc(L.done)}</button>
    </div>
  </div>
  `;
  const wide = route.variant === 'home' || route.shell;
  const cupBtn = (n) => `
        <button type="button" data-cups="${esc(n)}" aria-pressed="${n === 1}" data-action="coffee" data-arg="${esc(n)}" class="coffee-modal-cup px-3.5 py-1.5 rounded-full text-xs font-bold border border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 aria-pressed:bg-amber-700 aria-pressed:border-amber-700 aria-pressed:text-white dark:aria-pressed:text-white transition-colors">${esc(n)} ${esc(L.cup)}</button>`;
  // shown when VietQR does not answer: drawn here, so the account number goes to no other site
  const line = (y, text) => `<text x="160" y="${y}" font-family="sans-serif" font-size="28" font-weight="700" text-anchor="middle" fill="#0f172a">${esc(text)}</text>`;
  const fallback = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320"><rect width="320" height="320" fill="#fff"/>${line(150, c.bankShort)}${line(190, c.account)}</svg>`)}`;
  return `
  <div
    id="coffee-modal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-coffee-title"
    class="fixed inset-0 z-50 hidden items-center justify-center p-4${wide ? ' sm:p-6' : ''} bg-slate-950/65 backdrop-blur-md"
  >
    <div class="${wide ? 'no-scrollbar relative w-full max-w-[69rem] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain' : 'relative w-full max-w-lg max-h-[92vh] overflow-y-auto'} rounded-3xl bg-white dark:bg-slate-900 border border-amber-500/30 dark:border-white/15 shadow-2xl p-6 sm:p-8${wide ? ' lg:p-10' : ''} text-center">
      <button
        type="button"
        data-action="close" data-arg="coffee-modal"
        aria-label="Đóng cửa sổ mời cà phê"
        class="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
      >
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
${wide ? `
      <div class="grid md:grid-cols-[minmax(0,1fr)_auto] md:gap-x-10 lg:gap-x-14 md:text-left">
      <div class="md:pr-10">` : ''}
      <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold mb-2">
        <span>☕</span>
        <span>${esc(c.badge)}</span>
      </div>

      <${H} id="modal-coffee-title" class="font-display text-xl font-extrabold text-slate-900 dark:text-white">
        ${esc(c.title)}
      </${H}>
      <p id="qr-cups-display" class="text-xs text-slate-500 dark:text-slate-400 mt-1">
        ${esc(String(c.cupsText).replace('{cups}', 1))}
      </p>${wide ? `
      </div>` : ''}

      <p class="mt-4 text-left text-sm leading-relaxed rounded-2xl border-l-4 border-amber-500 bg-amber-500/10 px-4 py-3 text-slate-800 dark:text-slate-100">
        ${rich(c.invite, { strong: 'font-extrabold' })}
        <strong class="block mt-1 font-extrabold text-amber-700 dark:text-amber-300">${esc(c.thanks)}</strong>
      </p>

      <div class="${wide ? 'mt-4 mb-4' : 'mt-5'} flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Chọn số ly cà phê">${c.cups.map(cupBtn).join('')}
        <label class="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full text-xs font-bold border border-amber-500/40 text-amber-800 dark:text-amber-300 focus-within:ring-2 focus-within:ring-amber-500/50">
          ${esc(L.other)}
          <input id="coffee-modal-custom" type="number" min="1" max="100" inputmode="numeric" placeholder="10" aria-label="Số ly tùy chọn (1–100)"
            data-coffee-custom
            class="w-12 px-1 py-0.5 rounded-md bg-amber-500/10 text-center text-slate-900 dark:text-white outline-none" />
          ${esc(L.cup)}
        </label>
      </div>

      <div class="${wide ? 'mb-5 mx-auto w-full max-w-[18rem] sm:max-w-[20rem] lg:max-w-[22rem] aspect-square md:w-[20rem] lg:w-[22rem] md:my-0 md:col-start-2 md:row-start-1 md:row-span-5 md:self-center' : 'my-5 mx-auto w-72 h-72 sm:w-80 sm:h-80'} rounded-3xl bg-white p-3.5 shadow-md border-2 border-amber-500/35 flex items-center justify-center relative overflow-hidden">
        <img
          id="vietqr-image"
          loading="lazy"
          src="${esc(one.src)}"
          alt="Mã VietQR ${esc(c.bankShort)} - ${esc(c.account)}"
          class="w-full h-full object-contain rounded-2xl"
          data-fallback="${esc(fallback)}"
        />
      </div>

      <div class="rounded-2xl bg-slate-100/90 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 p-4 text-left space-y-2.5 text-xs sm:text-sm">
        <div class="flex items-center justify-between">
          <span class="text-slate-600 dark:text-slate-400">${esc(L.amount)}:</span>
          <span id="qr-amount-display" class="font-display font-extrabold text-base text-amber-700 dark:text-amber-400">
            ${vnd(c.price)}
          </span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-slate-600 dark:text-slate-400">${esc(L.bank)}:</span>
          <span class="font-bold text-indigo-600 dark:text-indigo-400">${esc(c.bankName)}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-slate-600 dark:text-slate-400">${esc(L.holder)}:</span>
          <span class="font-semibold text-slate-900 dark:text-white">${esc(c.holder)}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-slate-600 dark:text-slate-400">${esc(L.account)}:</span>
          <button
            type="button"
            data-action="copy" data-arg="${esc(c.account)}" data-toast="Đã sao chép số tài khoản ${esc(c.bankShort)}: ${esc(c.account)}!"
            class="inline-flex items-center gap-1.5 font-mono font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            <span>${esc(c.account)}</span>
            <i data-lucide="copy" class="w-3.5 h-3.5"></i>
          </button>
        </div>
        <div class="pt-2 border-t border-slate-200/70 dark:border-white/10">
          <span class="text-slate-600 dark:text-slate-400 block text-xs mb-1">${esc(L.note)}:</span>
          <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200/70 dark:border-white/10">
            <span id="qr-note-text" class="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
              ${esc(one.note)}
            </span>
            <button
              type="button"
              data-action="copy" data-copy-from="qr-note-text" data-toast="${esc(c.noteToast)}"
              class="shrink-0 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline"
            >
              ${esc(L.copy)}
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        data-action="close" data-arg="coffee-modal" data-toast="${esc(c.doneToast)}"
        class="mt-5 w-full py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-display font-bold text-xs sm:text-sm hover:opacity-90 transition-opacity"
      >
        ${esc(L.done)}
      </button>${wide ? `
      </div>` : ''}
    </div>
  </div>
  `;
}

export function renderMeta(data, route) {
  const m = data.pages[route.page].meta, t = route.metaTags || ['title'];
  const tags = [`<title>${esc(m.title)}</title>`];
  if (t.includes('description')) tags.push(`<meta name="description" content="${esc(m.description)}" />`);
  // every share picture is 1200×630: those in public/og/, and the uploaded ones (js/admin.js cuts them to that size)
  const og = { title: m.title, description: m.description, site_name: data.pages.home.meta.siteName || 'MạnhNT', image: 'https://manh.info.vn' + (m.image || OG_IMAGES[0]), 'image:width': 1200, 'image:height': 630, 'image:alt': m.imageAlt };
  if (t.includes('og')) tags.push(...Object.entries(og).map(([k, v]) => `<meta property="og:${k}" content="${esc(v)}" />`));
  return '\n  ' + tags.join('\n  ') + '\n  ';
}

export function renderNotFound(data, route) {
  const n = data.site.notFound;
  const button = (b) => `
          <a href="${esc(siteLink(route, b.href))}" class="inline-flex items-center gap-2 px-5 py-3 rounded-2xl ${b.primary ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-indigo-600 dark:hover:bg-indigo-400' : 'bg-white/70 hover:bg-white dark:bg-white/10 dark:hover:bg-white/15 border border-slate-200 dark:border-white/15'} font-semibold text-sm transition-all">${icon(b.icon, 'w-4 h-4')} ${esc(b.label)}</a>`;
  return `
    <section class="bento-card rounded-3xl p-8 sm:p-12 text-center">
      <div class="relative z-10 max-w-xl mx-auto">
        <p class="font-display text-6xl sm:text-7xl font-extrabold bg-gradient-to-r from-indigo-600 to-sky-500 bg-clip-text text-transparent">${esc(n.code)}</p>
        <h1 class="mt-3 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">${esc(n.title)}</h1>
        <p class="mt-3 text-slate-600 dark:text-slate-300">${esc(n.message)}</p>
        <div class="mt-6 flex flex-wrap justify-center gap-2">${n.buttons.filter((b) => !b.hidden).map(button).join('')}
        </div>
      </div>
    </section>
  `;
}
